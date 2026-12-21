/* Online play: the room screens, and keeping one race in step between browsers. */
(function (root) {
  'use strict';
  const { t } = root.I18n;
  const $ = id => document.getElementById(id);
  const NAME_KEY = 'car-racing-game.name';
  const SEND_EVERY = 0.1; // seconds between position updates

  const REACTIONS = ['📣', '👍', '😂', '🔥', '😡', '👋']; // 0 is the horn
  let pickers = null;
  let game = null, conn = null, room = null, myId = null, startAt = 0, sentAt = -1, reactedAt = 0;

  const savedName = () => { try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; } };
  const saveName = n => { try { localStorage.setItem(NAME_KEY, n); } catch { /* remembered for this visit only */ } };
  const status = text => { $('netStatus').textContent = text; };
  const isHost = () => !!room && room.host === myId;

  function init(api) {
    game = api;
    $('playOnline').hidden = !root.Net.enabled;
    $('playerName').value = savedName();
    $('playOnline').onclick = () => { status(''); game.show('online'); };
    $('onlineBack').onclick = () => { leave(); game.show('menu'); };
    $('createRoom').onclick = () => connect(root.Net.newCode(), true);
    $('joinForm').onsubmit = e => {
      e.preventDefault();
      const code = root.Net.cleanCode($('roomInput').value);
      if (code.length === 5) connect(code, false); else status(t('netErrors_notFound'));
    };
    $('copyLink').onclick = async () => {
      const link = inviteLink();
      try { await navigator.clipboard.writeText(link); $('copyLink').textContent = t('copied'); } catch { $('copyLink').textContent = link; }
    };
    $('startOnline').onclick = () => conn && conn.send({ t: 'start' });
    $('leaveRoom').onclick = () => { leave(); game.show('menu'); };
    const set = key => value => conn && conn.send({ t: 'set', key, value });
    pickers = {
      track: root.UI.choice('roomTrack', 'track', root.Tracks.IDS, 'coast', set('track')),
      weather: root.UI.choice('roomWeather', 'weather', [...root.Race.WEATHER, 'random'], 'clear', set('weather')),
      level: root.UI.choice('roomLevel', 'difficulty', ['easy', 'normal', 'hard'], 'normal', set('level')),
      races: root.UI.choice('roomRaces', 'races', [[1, 'oneRace'], [3, 'tour3'], [5, 'tour5']], 1, set('races')),
    };
    $('reactions').replaceChildren(...REACTIONS.map((icon, k) => {
      const b = document.createElement('button');
      b.textContent = icon; b.title = k ? String(k) : 'H';
      if (!k) b.dataset.i18nLabel = 'horn';
      b.onclick = () => { react(k); b.blur(); };
      return b;
    }));
  }

  const inviteLink = () => `${location.href.split('#')[0]}#room-${conn.code}`;

  /* A link that ends in #room-CODE opens the join screen with the code filled in */
  function openInvite() {
    const m = location.hash.match(/^#room-(\w{5})$/);
    if (!m || !root.Net.enabled) return;
    $('roomInput').value = root.Net.cleanCode(m[1]);
    status(''); game.show('online');
  }

  function connect(code, create) {
    if (conn) return;
    const name = $('playerName').value.trim() ;
    saveName(name);
    status(t('connecting'));
    conn = root.Net.join({ code, create, name, body: root.Garage.car().body, onMessage: receive, onClose: closed });
  }

  function closed(reason) {
    const wasRacing = !!game.race();
    conn = room = null;
    if (wasRacing) game.menu();
    status(t('netErrors_' + reason)); game.show('online');
  }

  function leave() {
    if (conn) conn.leave();
    conn = room = null;
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }

  function receive(m) {
    const race = game.race();
    const car = id => race && race.cars.find(c => c.id === id);
    switch (m.t) {
      case 'welcome': myId = m.id; break;
      case 'room': {
        const first = !room;
        room = m;
        if (race) race.net.driver = m.driver === myId;
        paintLobby();
        if (first) showLobby();
        break;
      }
      case 'start':
        startAt = m.at; sentAt = -1;
        game.begin({ seed: m.seed, track: m.track, weather: m.weather, difficulty: m.level, countdown: (startAt - conn.now()) / 1000, net: { driver: m.driver === myId, humans: m.players.map(p => ({ ...p, me: p.id === myId })) } });
        break;
      case 'state': { const c = car(m.id); if (c) race.receive(c, m.at, ...m.s); break; }
      case 'bots':
        if (race && !race.net.driver) race.cars.filter(c => c.kind === 'rival').forEach((c, i) => {
          const b = m.b[i];
          if (b) { race.receive(c, m.at, b[0], b[1], b[2], 0); c.finish = b[3]; }
        });
        break;
      case 'react': { const c = car(m.id); if (c && REACTIONS[m.k]) showReaction(c, m.k, race); break; }
      case 'finish': { const c = car(m.id); if (c) c.finish = m.time; break; }
      case 'left': {
        const c = car(m.id);
        if (c && c.finish == null) { race.removeCar(c); if (c.dot) c.dot.remove(); game.say(t('leftRace', { name: c.name })); }
        break;
      }
    }
  }

  /* Horn (0) or emoji (1–5): shown above the car and in the feed */
  function react(k) {
    const race = game.race(), now = performance.now();
    if (!conn || !race || now - reactedAt < 350) return;
    reactedAt = now;
    conn.send({ t: 'react', k });
    showReaction(race.player, k, race);
  }
  function showReaction(c, k, race) {
    c.say = { text: REACTIONS[k], until: performance.now() + 2200 };
    if (k === 0) root.Sound.horn(c === race.player ? 1 : Math.max(0.15, 1 - Math.abs(c.z - race.player.z) / 12000));
    const li = document.createElement('li');
    li.textContent = `${c === race.player ? t('you') : c.name} ${REACTIONS[k]}`; // text only: names come from other people
    $('feed').append(li);
    while ($('feed').children.length > 4) $('feed').firstChild.remove();
    setTimeout(() => li.remove(), 3500);
  }

  /* Sends the own car, and for the driver also the computer rivals */
  function sync(race) {
    if (!conn || race.state === 'countdown') return;
    const every = race.state === 'finished' ? SEND_EVERY * 3 : SEND_EVERY;
    if (race.time - sentAt < every) return;
    sentAt = race.time;
    const p = race.player, r = v => Math.round(v * 1000) / 1000, at = r(race.time);
    conn.send({ t: 'state', at, s: [Math.round(p.z), r(p.x), Math.round(p.speed), r(p.steer)] });
    if (race.net.driver) {
      const bots = race.cars.filter(c => c.kind === 'rival');
      if (bots.length) conn.send({ t: 'bots', at, b: bots.map(c => [Math.round(c.z), r(c.x), Math.round(c.speed), c.finish == null ? null : r(c.finish)]) });
    }
  }

  function showLobby() { if (room) { paintLobby(); game.show('lobby'); } }

  function paintLobby() {
    if (!room || !conn) return;
    const host = isHost(), waiting = room.phase === 'race';
    $('roomCode').textContent = conn.code;
    $('copyLink').textContent = t('copyLink');
    $('playerCount').textContent = t('players', { count: room.players.length, total: root.Race.FIELD });
    $('playerList').replaceChildren(...(room.tour ? [...room.players].sort((a, b) => b.points - a.points) : room.players).map(p => {
      const li = document.createElement('li'), dot = document.createElement('i'), mark = document.createElement('small');
      if (p.id === myId) li.className = 'me';
      dot.style.background = root.Race.PLAYER_COLORS[p.color];
      li.append(dot, p.name); // text only: names come from other people
      if (p.id === room.host) { mark.textContent = t('hostMark'); li.append(mark); }
      if (room.tour) { const b = document.createElement('b'); b.textContent = t('points', { n: p.points }); li.append(b); }
      return li;
    }));
    const tour = room.tour, touring = !!tour && tour.done < tour.total, over = !!tour && !touring;
    for (const key in pickers) { pickers[key].set(room[key]); pickers[key].disable(!host || waiting || touring); }
    const top = Math.max(...room.players.map(p => p.points));
    const leaders = room.players.filter(p => p.points === top).map(p => p.name).join(', '); // a tie has several champions
    $('tourNote').textContent = over ? t('champion', { name: leaders }) : touring && !waiting ? t('tourProgress', { done: tour.done, total: tour.total, track: t(room.next) }) : '';
    $('startOnline').hidden = !host || waiting;
    $('startOnline').textContent = t(touring && tour.done ? 'nextRace' : 'startRace');
    $('lobbyNote').textContent = waiting ? t('waitRace') : host ? (room.players.length < root.Race.FIELD ? t('botsFill') : '') : t('waitHost');
  }

  root.Online = {
    init, openInvite, sync, leave, react,
    backToRoom() { if (conn) conn.send({ t: 'back' }); showLobby(); },
    raceClock: () => (conn ? (conn.now() - startAt) / 1000 : Infinity),
    finished: time => conn && conn.send({ t: 'finish', time: Math.round(time * 1000) / 1000 }),
  };
})(window);
