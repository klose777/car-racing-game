import Tracks from '../../js/tracks.js';
import Cars from '../../js/cars.js';

/*
 * Room server. Each room is one Durable Object that relays messages between up to 8 players.
 * Rooms are not stored: a room exists only while someone is connected to it.
 * World records are kept in one more Durable Object, Board.
 * The physics runs in the browsers; the server owns the clock, the player list and the start.
 */
const MAX_PLAYERS = 8;
const MAX_MESSAGE = 2048;       // characters
const MAX_RATE = 40;            // messages per second and player
const START_DELAY = 5000;       // ms between pressing start and "go"
const LEVELS = ['easy', 'normal', 'hard'];
const WEATHERS = ['clear', 'rain', 'fog', 'random'];
const RACES = [1, 3, 5];
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1]; // tournament points by place among the people in the room
const REACTIONS = 6;
const BOARD_SIZE = 20;
const CODE = /^[A-HJ-NP-Z2-9]{5}$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const allowed = env.ALLOWED_ORIGINS.split(',').map(s => s.trim()), origin = request.headers.get('Origin');
    const originOk = allowed.includes('*') || allowed.includes(origin);
    const board = url.pathname.match(/^\/board\/(\w+)$/);
    if (board) return originOk && Tracks.IDS.includes(board[1]) ? records(request, env, board[1], origin) : new Response('Not found', { status: 404 });
    const match = url.pathname.match(/^\/room\/([^/]+)$/);
    if (!match) return new Response('Car racing room server', { status: url.pathname === '/' ? 200 : 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (!originOk) return new Response('Origin not allowed', { status: 403 });
    if (!CODE.test(match[1])) return new Response('Bad room code', { status: 400 });
    return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request);
  },
};

async function records(request, env, track, origin) {
  const headers = { 'Access-Control-Allow-Origin': origin || '*', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  if (request.method !== 'GET' && request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers });
  const body = request.method === 'POST' ? (await request.text()).slice(0, 500) : undefined;
  const reply = await env.BOARD.get(env.BOARD.idFromName('world')).fetch(`https://board/${track}`, { method: request.method, body, headers: { 'X-Client': request.headers.get('CF-Connecting-IP') || '' } });
  return new Response(reply.body, { status: reply.status, headers: { ...headers, 'Content-Type': 'application/json' } });
}

/* Best race time of each player per track. Times come from the browser, so only impossible ones can be refused. */
export class Board {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS times (track TEXT, player TEXT, name TEXT, time REAL, car TEXT, at INTEGER, PRIMARY KEY (track, player))');
    this.recent = new Map(); // address -> [minute, count]; in memory only
  }

  async fetch(request) {
    const track = new URL(request.url).pathname.slice(1);
    let rank = null;
    if (request.method === 'POST') {
      const who = request.headers.get('X-Client'), minute = Math.floor(Date.now() / 60000), [m, n] = this.recent.get(who) || [minute, 0];
      if (m === minute && n >= 6) return Response.json({ error: 'slow down' }, { status: 429 });
      if (this.recent.size > 5000) this.recent.clear();
      this.recent.set(who, [minute, m === minute ? n + 1 : 1]);
      let b;
      try { b = JSON.parse(await request.text()); } catch { b = null; }
      const name = cleanName(b && b.name), fastest = Tracks.build(track).length * 3 / 16000;
      if (!b || !name || !/^[\w-]{8,40}$/.test(b.player) || !Cars.IDS.includes(b.car) || !finite(b.time) || b.time < fastest || b.time > 3600) return Response.json({ error: 'bad request' }, { status: 400 });
      this.sql.exec(`INSERT INTO times VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (track, player) DO UPDATE SET name = excluded.name,
        car = CASE WHEN excluded.time < time THEN excluded.car ELSE car END, at = CASE WHEN excluded.time < time THEN excluded.at ELSE at END, time = MIN(time, excluded.time)`,
      track, b.player, name, Math.round(b.time * 1000) / 1000, b.car, Date.now());
      const mine = this.sql.exec('SELECT time FROM times WHERE track = ? AND player = ?', track, b.player).one().time;
      rank = this.sql.exec('SELECT COUNT(*) AS n FROM times WHERE track = ? AND time < ?', track, mine).one().n + 1;
    }
    const rows = this.sql.exec('SELECT name, time, car FROM times WHERE track = ? ORDER BY time, at LIMIT ?', track, BOARD_SIZE).toArray();
    return Response.json({ rows, rank });
  }
}

const finite = v => typeof v === 'number' && Number.isFinite(v);
const cleanName = v => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 14) || null;

export class Room {
  constructor() {
    this.players = new Map(); // id -> { ws, name, color, racing, done }
    this.nextId = 1;
    this.host = null;   // owns the room: picks the level and starts races
    this.driver = null; // simulates the computer rivals in the current race
    this.phase = 'lobby';
    this.reset();
  }

  reset() {
    this.settings = { level: 'normal', track: 'coast', weather: 'clear', races: 1 };
    this.tour = null; // { total, done } while a tournament is on
  }

  fetch(request) {
    const create = new URL(request.url).searchParams.get('create') === '1';
    const [client, ws] = Object.values(new WebSocketPair());
    ws.accept();
    const error = !this.players.size && !create ? 'notFound' : this.players.size && create ? 'taken' : this.players.size >= MAX_PLAYERS ? 'full' : null;
    if (error) {
      ws.send(JSON.stringify({ t: 'error', code: error }));
      ws.close(4000, error);
      return new Response(null, { status: 101, webSocket: client });
    }

    const used = [...this.players.values()].map(p => p.color);
    const id = this.nextId++;
    const player = { ws, name: `Player ${id}`, color: [0, 1, 2, 3, 4, 5, 6, 7].find(c => !used.includes(c)), body: 'sport', racing: false, time: null, points: 0, count: 0, second: 0 };
    this.players.set(id, player);
    if (this.host == null) this.host = id;
    ws.addEventListener('message', e => this.receive(id, player, e.data));
    ws.addEventListener('close', () => this.leave(id));
    ws.addEventListener('error', () => this.leave(id));
    this.send(player, { t: 'welcome', id, now: Date.now() });
    this.announce();
    return new Response(null, { status: 101, webSocket: client });
  }

  receive(id, player, data) {
    const now = Date.now(), second = Math.floor(now / 1000);
    if (player.second !== second) { player.second = second; player.count = 0; }
    if (++player.count > MAX_RATE || typeof data !== 'string' || data.length > MAX_MESSAGE) return;
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const isHost = id === this.host;

    switch (m.t) {
      case 'ping': return this.send(player, { t: 'pong', c: m.c, now });
      case 'name': player.name = cleanName(m.name) || player.name; if (Cars.IDS.includes(m.body)) player.body = m.body; return this.announce();
      case 'set':
        if (isHost && this.phase === 'lobby' && !this.touring() && { level: LEVELS, track: Tracks.IDS, weather: WEATHERS, races: RACES }[m.key]?.includes(m.value)) { this.settings[m.key] = m.value; this.announce(); }
        return;
      case 'react': // horn or emoji
        if (player.racing && Number.isInteger(m.k) && m.k >= 0 && m.k < REACTIONS && now - (player.reacted || 0) > 300) { player.reacted = now; this.broadcast({ t: 'react', id, k: m.k }, id, true); }
        return;
      case 'start': return isHost && this.phase === 'lobby' ? this.start(now) : undefined;
      case 'state': // own car: [z, x, speed, steer]
        if (player.racing && finite(m.at) && Array.isArray(m.s) && m.s.length === 4 && m.s.every(finite)) this.broadcast({ t: 'state', id, at: m.at, s: m.s }, id, true);
        return;
      case 'bots': // computer rivals, simulated by the driver: [z, x, speed, finish | null] each
        if (id === this.driver && player.racing && finite(m.at) && Array.isArray(m.b) && m.b.length < MAX_PLAYERS && m.b.every(b => Array.isArray(b) && b.length === 4 && b.slice(0, 3).every(finite) && (b[3] === null || finite(b[3])))) this.broadcast({ t: 'bots', at: m.at, b: m.b }, id, true);
        return;
      case 'finish':
        if (player.racing && player.time === null && finite(m.time) && m.time > 0) {
          player.time = m.time;
          this.broadcast({ t: 'finish', id, time: m.time }, id, true);
          this.checkDone();
        }
        return;
      case 'back': // left the race for the room screen
        player.racing = false;
        this.pickDriver();
        this.checkDone();
        return this.announce();
    }
  }

  start(now) {
    this.phase = 'race';
    this.driver = this.host;
    if (!this.touring()) {
      this.tour = this.settings.races > 1 ? { total: this.settings.races, done: 0 } : null;
      for (const p of this.players.values()) p.points = 0;
    }
    for (const p of this.players.values()) { p.racing = true; p.time = null; }
    const random = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
    const weather = this.settings.weather === 'random' ? WEATHERS[random(3)] : this.settings.weather;
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    this.broadcast({ t: 'start', at: now + START_DELAY, seed, level: this.settings.level, track: this.nextTrack(), weather, driver: this.driver, players: this.list() });
    this.announce();
  }

  touring() { return !!this.tour && this.tour.done < this.tour.total; }

  /* A tournament moves on to the next track after every race */
  nextTrack() {
    const i = Tracks.IDS.indexOf(this.settings.track) + (this.touring() ? this.tour.done : 0);
    return Tracks.IDS[i % Tracks.IDS.length];
  }

  /* The room reopens once everyone who is still racing has finished */
  checkDone() {
    if (this.phase !== 'race') return;
    if ([...this.players.values()].some(p => p.racing && p.time === null)) return;
    this.phase = 'lobby';
    const finished = [...this.players.values()].filter(p => p.time !== null).sort((a, b) => a.time - b.time);
    if (this.tour && finished.length) {
      this.tour.done++;
      finished.forEach((p, i) => { p.points += POINTS[i]; });
    }
    for (const p of this.players.values()) p.time = p.racing ? p.time : null;
    this.announce();
  }

  pickDriver() {
    const current = this.players.get(this.driver);
    if (current && current.racing) return;
    const next = [...this.players].find(([, p]) => p.racing);
    this.driver = next ? next[0] : null;
  }

  leave(id) {
    if (!this.players.delete(id)) return;
    if (this.host === id) this.host = this.players.size ? [...this.players.keys()][0] : null;
    this.pickDriver();
    if (!this.players.size) { this.phase = 'lobby'; this.reset(); return; }
    this.broadcast({ t: 'left', id });
    this.checkDone();
    this.announce();
  }

  list() { return [...this.players].map(([id, p]) => ({ id, name: p.name, color: p.color, body: p.body, points: p.points })); }
  announce() { this.broadcast({ t: 'room', host: this.host, driver: this.driver, phase: this.phase, ...this.settings, tour: this.tour, next: this.nextTrack(), players: this.list() }); }
  send(player, message) { try { player.ws.send(JSON.stringify(message)); } catch { /* closing socket: its close event cleans up */ } }
  broadcast(message, except, racingOnly) {
    const text = JSON.stringify(message);
    for (const [id, p] of this.players) if (id !== except && (!racingOnly || p.racing)) { try { p.ws.send(text); } catch { /* see send() */ } }
  }
}
