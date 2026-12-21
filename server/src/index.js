/*
 * Room server. Each room is one Durable Object that relays messages between up to 8 players.
 * Nothing is stored: a room exists only while someone is connected to it.
 * The physics runs in the browsers; the server owns the clock, the player list and the start.
 */
const MAX_PLAYERS = 8;
const MAX_MESSAGE = 2048;       // characters
const MAX_RATE = 40;            // messages per second and player
const START_DELAY = 5000;       // ms between pressing start and "go"
const LEVELS = ['easy', 'normal', 'hard'];
const CODE = /^[A-HJ-NP-Z2-9]{5}$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const match = url.pathname.match(/^\/room\/([^/]+)$/);
    if (!match) return new Response('Car racing room server', { status: url.pathname === '/' ? 200 : 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const allowed = env.ALLOWED_ORIGINS.split(',').map(s => s.trim());
    if (!allowed.includes('*') && !allowed.includes(request.headers.get('Origin'))) return new Response('Origin not allowed', { status: 403 });
    if (!CODE.test(match[1])) return new Response('Bad room code', { status: 400 });
    return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request);
  },
};

const finite = v => typeof v === 'number' && Number.isFinite(v);
const cleanName = v => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 14) || null;

export class Room {
  constructor() {
    this.players = new Map(); // id -> { ws, name, color, racing, done }
    this.nextId = 1;
    this.host = null;   // owns the room: picks the level and starts races
    this.driver = null; // simulates the computer rivals in the current race
    this.phase = 'lobby';
    this.level = 'normal';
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
    const player = { ws, name: `Player ${id}`, color: [0, 1, 2, 3, 4, 5, 6, 7].find(c => !used.includes(c)), racing: false, done: false, count: 0, second: 0 };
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
      case 'name': player.name = cleanName(m.name) || player.name; return this.announce();
      case 'level':
        if (isHost && this.phase === 'lobby' && LEVELS.includes(m.level)) { this.level = m.level; this.announce(); }
        return;
      case 'start': return isHost && this.phase === 'lobby' ? this.start(now) : undefined;
      case 'state': // own car: [z, x, speed, steer]
        if (player.racing && finite(m.at) && Array.isArray(m.s) && m.s.length === 4 && m.s.every(finite)) this.broadcast({ t: 'state', id, at: m.at, s: m.s }, id, true);
        return;
      case 'bots': // computer rivals, simulated by the driver: [z, x, speed, finish | null] each
        if (id === this.driver && player.racing && finite(m.at) && Array.isArray(m.b) && m.b.length < MAX_PLAYERS && m.b.every(b => Array.isArray(b) && b.length === 4 && b.slice(0, 3).every(finite) && (b[3] === null || finite(b[3])))) this.broadcast({ t: 'bots', at: m.at, b: m.b }, id, true);
        return;
      case 'finish':
        if (player.racing && !player.done && finite(m.time) && m.time > 0) {
          player.done = true;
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
    for (const p of this.players.values()) { p.racing = true; p.done = false; }
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    this.broadcast({ t: 'start', at: now + START_DELAY, seed, level: this.level, driver: this.driver, players: this.list() });
    this.announce();
  }

  /* The room reopens once everyone who is still racing has finished */
  checkDone() {
    if (this.phase !== 'race') return;
    if ([...this.players.values()].some(p => p.racing && !p.done)) return;
    this.phase = 'lobby';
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
    if (!this.players.size) { this.phase = 'lobby'; this.level = 'normal'; return; }
    this.broadcast({ t: 'left', id });
    this.checkDone();
    this.announce();
  }

  list() { return [...this.players].map(([id, p]) => ({ id, name: p.name, color: p.color })); }
  announce() { this.broadcast({ t: 'room', host: this.host, driver: this.driver, phase: this.phase, level: this.level, players: this.list() }); }
  send(player, message) { try { player.ws.send(JSON.stringify(message)); } catch { /* closing socket: its close event cleans up */ } }
  broadcast(message, except, racingOnly) {
    const text = JSON.stringify(message);
    for (const [id, p] of this.players) if (id !== except && (!racingOnly || p.racing)) { try { p.ws.send(text); } catch { /* see send() */ } }
  }
}
