/* World records: the table screen and sending a time from the results screen. */
(function (root) {
  'use strict';
  const { t } = root.I18n;
  const $ = id => document.getElementById(id);
  const NAME_KEY = 'car-racing-game.name', ID_KEY = 'car-racing-game.player', SENT_KEY = 'car-racing-game.sent';
  const read = (key, fallback) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* this visit only */ } };
  const base = () => root.GAME_CONFIG.server.replace(/^ws/, 'http');
  const enabled = () => !!root.GAME_CONFIG.server;
  let app = null, picker = null, pending = null, asked = 0;
  let sent = {};
  try { sent = JSON.parse(read(SENT_KEY, '{}')) || {}; } catch { /* damaged entry: start fresh */ }

  /* Random id that lets a player improve their own row; it says nothing about the person */
  function playerId() {
    let id = read(ID_KEY, '');
    if (!id) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); write(ID_KEY, id); }
    return id;
  }

  async function call(track, body) {
    const r = await fetch(`${base()}/board/${track}`, { signal: AbortSignal.timeout(10000), ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  async function open(track) {
    const n = ++asked;
    picker.set(track);
    $('recordBody').replaceChildren(); $('recordStatus').textContent = t('loading');
    try {
      const { rows } = await call(track);
      if (n !== asked) return; // another track was chosen meanwhile
      $('recordStatus').textContent = rows.length ? '' : t('noRecords');
      $('recordBody').replaceChildren(...rows.map((r, i) => {
        const tr = document.createElement('tr');
        // Names come from other people, so they only ever go in as text
        for (const text of [i + 1, r.name, root.Cars.IDS.includes(r.car) ? t('car_' + r.car) : '', root.Race.formatTime(r.time)]) tr.insertCell().textContent = text;
        return tr;
      }));
    } catch { if (n === asked) $('recordStatus').textContent = t('recordsFailed'); }
  }

  function init(api) {
    app = api;
    picker = root.UI.choice('recordTrack', 'track', root.Tracks.IDS, 'coast', open);
    $('openRecords').hidden = !enabled();
    $('openRecords').onclick = () => { app.show('records'); open(app.track()); };
    $('recordsBack').onclick = () => app.show('menu');
    $('recordForm').onsubmit = async e => {
      e.preventDefault();
      const name = $('recordName').value.trim(), entry = pending, button = $('recordForm').querySelector('button');
      if (!name) { $('recordNote').textContent = t('needName'); return; }
      if (!entry) return;
      write(NAME_KEY, name); button.disabled = true;
      try {
        const { rank } = await call(entry.track, { ...entry, name, player: playerId() });
        sent[entry.track] = entry.time; write(SENT_KEY, JSON.stringify(sent));
        pending = null; $('recordNote').textContent = t('recordSent', { n: rank });
      } catch { $('recordNote').textContent = t('recordFailed'); button.disabled = false; }
    };
  }

  /* Offers to send a time only if it beats the player's last sent one; nothing is sent without the button */
  function offer(track, time, car) {
    const better = enabled() && !(sent[track] <= time);
    $('recordForm').hidden = !better;
    if (!better) return;
    pending = { track, time: Math.round(time * 1000) / 1000, car };
    $('recordName').value = read(NAME_KEY, '');
    $('recordNote').textContent = t('sendNote');
    $('recordForm').querySelector('button').disabled = false;
  }

  root.Records = { init, offer };
})(window);
