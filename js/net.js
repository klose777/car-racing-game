/* Connection to a room: WebSocket messages plus a clock shared with the server. */
(function (root) {
  'use strict';
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I
  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ALPHABET[b % ALPHABET.length]).join('');
  const cleanCode = s => String(s).toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 5);

  function join({ code, create, name, body, onMessage, onClose }) {
    const ws = new WebSocket(`${root.GAME_CONFIG.server}/room/${code}${create ? '?create=1' : ''}`);
    let offset = 0, bestTrip = Infinity, timer = 0, reason = 'offline', left = false;
    const send = m => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };
    const ping = () => send({ t: 'ping', c: performance.now() });
    const giveUp = setTimeout(() => ws.close(), 10000);

    ws.onopen = () => {
      clearTimeout(giveUp);
      send({ t: 'name', name, body });
      for (let i = 0; i < 5; i++) setTimeout(ping, i * 150);
      timer = setInterval(ping, 5000);
    };
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === 'pong') {
        // The quickest round trip gives the most accurate clock
        const trip = performance.now() - m.c;
        bestTrip = Math.min(bestTrip * 1.05, 1e6);
        if (trip <= bestTrip) { bestTrip = trip; offset = m.now + trip / 2 - performance.now(); }
        return;
      }
      if (m.t === 'welcome') { reason = 'lost'; if (bestTrip === Infinity) offset = m.now - performance.now(); }
      if (m.t === 'error') { reason = m.code; return; }
      onMessage(m);
    };
    ws.onclose = () => { clearTimeout(giveUp); clearInterval(timer); if (!left) onClose(reason); };
    return { code, send, now: () => performance.now() + offset, leave() { left = true; ws.close(); } };
  }

  root.Net = { join, newCode, cleanCode, get enabled() { return !!root.GAME_CONFIG.server; } };
})(window);
