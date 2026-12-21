/* All artwork is drawn in code. Each sprite is baked once per night level and cached. */
(function (root) {
  'use strict';

  const t = root.I18n.t;
  const LEVELS = 9;
  const cache = new Map();

  function shade(hex, k) { // k<0 darkens, k>0 lightens
    const n = parseInt(hex.slice(1), 16);
    const f = v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }
  function poly(c, pts, fill) {
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath(); c.fillStyle = fill; c.fill();
  }
  function rr(c, x, y, w, h, r, fill) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); }
  function glow(c, x, y, r, rgb, a) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  /* ---------- Cars (rear view, 400×260) ---------- */
  // roof: [y, half width], base: half width of the cabin at the deck, deck: y of the rear deck
  const BODIES = {
    sport:   { roof: [40, 66], base: 96, deck: 98, round: 1, wing: [74, 154], stripes: [178, 208, 14], exhaust: [98, 302], wheel: 66 },
    classic: { roof: [28, 76], base: 100, deck: 100, round: 0.15, chrome: true, exhaust: [104], wheel: 50 },
    hatch:   { roof: [16, 88], base: 116, deck: 106, round: 0.7, roofWing: true, exhaust: [290], wheel: 58 },
    muscle:  { roof: [38, 80], base: 108, deck: 90, round: 0.45, lip: true, stripes: [156, 212, 32], exhaust: [84, 316], wheel: 76 },
    hyper:   { roof: [54, 56], base: 104, deck: 104, round: 1.2, wing: [58, 172], exhaust: [186, 214], wheel: 80, fins: true },
  };
  function racer(kind, color) {
    const o = BODIES[kind];
    return (c, lean) => {
      const s = lean * 20, [ry, rw] = o.roof, d = o.deck;
      glowShadow(c);
      // wheels
      rr(c, 44, 158, o.wheel, 84, 12, '#131317'); rr(c, 356 - o.wheel, 158, o.wheel, 84, 12, '#131317');
      // body paint
      const body = c.createLinearGradient(0, d - 2, 0, 215);
      body.addColorStop(0, shade(color, 0.28)); body.addColorStop(0.35, color); body.addColorStop(1, shade(color, -0.45));
      // cabin
      poly(c, [[200 - o.base + s, d + 6], [200 - rw + s * 1.7, ry], [200 + rw + s * 1.7, ry], [200 + o.base + s, d + 6]], shade(color, -0.3));
      poly(c, [[202 - rw + s * 1.7, ry - 6], [198 + rw + s * 1.7, ry - 6], [204 + rw + s * 1.7, ry + 6], [196 - rw + s * 1.7, ry + 6]], color);
      const glass = c.createLinearGradient(0, ry + 8, 0, d + 6);
      glass.addColorStop(0, '#0f1a24'); glass.addColorStop(1, '#4b6473');
      poly(c, [[218 - o.base + s, d + 4], [210 - rw + s * 1.7, ry + 10], [190 + rw + s * 1.7, ry + 10], [182 + o.base + s, d + 4]], glass);
      if (o.roofWing) rr(c, 200 - rw - 8 + s * 1.7, ry - 8, rw * 2 + 16, 13, 5, shade(color, -0.35));
      // body
      const k = o.round;
      c.beginPath();
      c.moveTo(38, 200); c.lineTo(34, d + 42); c.quadraticCurveTo(36 + s * 0.6 + k * 4, d + 4, 44 + k * 48 + s * 0.8, d);
      c.lineTo(356 - k * 48 + s * 0.8, d); c.quadraticCurveTo(364 + s * 0.6 - k * 4, d + 4, 366, d + 42);
      c.lineTo(362, 200); c.closePath(); c.fillStyle = body; c.fill();
      // stripes
      if (o.stripes) {
        const [a, b, w] = o.stripes, st = color === '#e9e4d8' ? '#c8102e' : '#f4efe4';
        c.globalAlpha = 0.9;
        for (const x of [a, b]) poly(c, [[x + s, d], [x + w + s, d], [x + w + 1, 136], [x - 1, 136]], st);
        c.globalAlpha = 1;
      }
      // spoiler
      if (o.wing) {
        const [wy, ww] = o.wing;
        rr(c, 84 + s, wy + 8, 10, d - wy + 4, 2, '#17171b'); rr(c, 306 + s, wy + 8, 10, d - wy + 4, 2, '#17171b');
        rr(c, 200 - ww + s, wy, ww * 2, 14, 5, shade(color, -0.2)); rr(c, 200 - ww + s, wy, ww * 2, 5, 4, shade(color, 0.35));
      }
      if (o.lip) rr(c, 60 + s, d - 7, 280, 10, 4, shade(color, -0.4));
      // rear panel
      if (o.chrome) { rr(c, 46, 184, 308, 18, 6, '#c9ccd0'); rr(c, 46, 184, 308, 6, 4, '#f1f3f5'); rr(c, 60, 128, 280, 3, 1, shade(color, 0.5)); }
      else rr(c, 52, 134, 296, 38, 8, '#1a1a1f');
      rr(c, 164, 142, 72, 22, 3, '#ece8dc');
      c.fillStyle = '#23232a'; c.font = '700 16px "Barlow Condensed", sans-serif'; c.textAlign = 'center';
      c.fillText('10 · AZ', 200, 159);
      // diffuser
      if (o.chrome) rr(c, 60, 204, 280, 14, 4, '#1d1d22');
      else {
        poly(c, [[62, 196], [338, 196], [318, 226], [82, 226]], '#17171b');
        const n = o.fins ? 9 : 5;
        for (let i = 0; i < n; i++) { const x = 200 + (i - (n - 1) / 2) * (o.fins ? 24 : 32); poly(c, [[x - 2, 200], [x + 2, 200], [x + 1, 224], [x - 3, 224]], '#3a3a42'); }
      }
      for (const x of o.exhaust) { c.beginPath(); c.arc(x, 208, 10, 0, 7); c.fillStyle = '#9a9a9f'; c.fill(); c.beginPath(); c.arc(x, 208, 7, 0, 7); c.fillStyle = '#0b0b0d'; c.fill(); }
    };
  }
  function glowShadow(c) {
    c.save(); c.translate(200, 238); c.scale(1, 0.1); glow(c, 0, 0, 200, '0,0,0', 0.75); c.restore();
  }
  const LIGHTS = {
    sport: c => { for (const x of [60, 264]) { rr(c, x, 143, 76, 14, 6, '#ff2d2d'); rr(c, x + 6, 146, 64, 5, 2, '#ffb3a6'); } },
    classic: c => { for (const x of [66, 96, 304, 334]) { c.beginPath(); c.arc(x, 156, 13, 0, 7); c.fillStyle = x === 96 || x === 304 ? '#ff9a2d' : '#ff2d2d'; c.fill(); } },
    hatch: c => { for (const x of [50, 326]) { rr(c, x, 116, 24, 54, 7, '#ff2d2d'); rr(c, x + 6, 122, 12, 20, 3, '#ffb3a6'); } },
    muscle: c => { for (const x of [60, 90, 120, 254, 284, 314]) rr(c, x, 141, 26, 24, 3, '#ff2d2d'); },
    hyper: c => { rr(c, 56, 138, 288, 5, 2, '#ff3b3b'); for (const x of [56, 300]) rr(c, x, 138, 44, 12, 4, '#ff2d2d'); },
  };

  function civil(kind, color) {
    return (c, lean) => {
      const s = lean * 14;
      const van = kind === 'van', top = van ? 12 : kind === 'taxi' ? 34 : 46;
      glowShadow(c);
      for (const x of [62, 284]) rr(c, x, 180, 54, 62, 9, '#131317');
      const g = c.createLinearGradient(0, top, 0, 215);
      g.addColorStop(0, shade(color, 0.22)); g.addColorStop(0.5, color); g.addColorStop(1, shade(color, -0.4));
      if (van) rr(c, 60 + s, top, 280, 200, 16, g);
      else {
        poly(c, [[84 + s, 118], [106 + s * 1.6, top], [294 + s * 1.6, top], [316 + s, 118]], g);
        rr(c, 52, 106, 296, 108, 20, g);
      }
      poly(c, van ? [[84 + s, 96], [90 + s, 32], [310 + s, 32], [316 + s, 96]]
        : [[106 + s, 112], [122 + s * 1.6, top + 12], [278 + s * 1.6, top + 12], [294 + s, 112]], '#22323d');
      if (van) { c.fillStyle = shade(color, -0.45); c.fillRect(199 + s, 100, 2, 100); }
      if (kind === 'taxi') {
        rr(c, 156 + s * 1.6, top - 20, 88, 22, 5, '#f4c430');
        c.fillStyle = '#1b1b1f'; c.font = '700 19px "Barlow Condensed", sans-serif'; c.textAlign = 'center';
        c.fillText(t('taxi'), 200 + s * 1.6, top - 3);
      }
      rr(c, 160, 160, 80, 24, 3, '#ece8dc');
      rr(c, 48, 196, 304, 20, 8, shade(color, -0.55));
    };
  }
  const civilLights = kind => c => {
    const y = kind === 'van' ? 122 : 128;
    for (const x of [64, 304]) rr(c, x, y, 32, kind === 'van' ? 50 : 26, 6, '#f03030');
  };

  /* ---------- Roadside ---------- */
  const P = {
    palm: { w: 300, h: 460, world: 1300, draw(c) {
      c.strokeStyle = '#7a5a3c'; c.lineWidth = 20; c.lineCap = 'round';
      c.beginPath(); c.moveTo(150, 458); c.quadraticCurveTo(140, 300, 154, 130); c.stroke();
      c.strokeStyle = '#5d432c'; c.lineWidth = 3;
      for (let y = 150; y < 450; y += 16) { c.beginPath(); c.moveTo(138, y); c.lineTo(160, y + 6); c.stroke(); }
      for (let k = 0; k < 13; k++) {
        const a = Math.PI * (0.92 + k / 12 * 1.16), len = 120 + (k % 3) * 14;
        const ex = 154 + Math.cos(a) * len, ey = 130 + Math.sin(a) * len * 0.75 + 40;
        const mx = 154 + Math.cos(a) * len * 0.6, my = 130 + Math.sin(a) * len * 0.95 - 16;
        c.beginPath(); c.moveTo(154, 124); c.quadraticCurveTo(mx, my - 12, ex, ey); c.quadraticCurveTo(mx, my + 20, 154, 138);
        c.fillStyle = ['#3f6b45', '#527d4c', '#345a3d'][k % 3]; c.fill();
      }
      for (const [x, y] of [[142, 150], [164, 152], [153, 160]]) { c.beginPath(); c.arc(x, y, 9, 0, 7); c.fillStyle = '#b5702f'; c.fill(); }
    } },
    cypress: { w: 120, h: 420, world: 560, draw(c) {
      c.fillStyle = '#5b4632'; c.fillRect(53, 380, 14, 40);
      c.beginPath(); c.moveTo(60, 4); c.bezierCurveTo(128, 180, 116, 380, 60, 396); c.bezierCurveTo(4, 380, -8, 180, 60, 4); c.fillStyle = '#2f5140'; c.fill();
      c.beginPath(); c.moveTo(60, 4); c.bezierCurveTo(74, 180, 70, 330, 52, 392); c.bezierCurveTo(4, 370, 0, 180, 60, 4); c.fillStyle = '#436a4e'; c.fill();
    } },
    bush: { w: 220, h: 110, world: 620, draw(c) {
      for (const [x, y, r, f] of [[60, 74, 38, '#6d7444'], [150, 72, 42, '#5f6a3f'], [104, 58, 50, '#7f8550']]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = f; c.fill(); }
      c.clearRect(0, 104, 220, 6);
    } },
    rock: { w: 220, h: 130, world: 700, draw(c) {
      poly(c, [[6, 128], [34, 54], [92, 14], [160, 34], [214, 128]], '#94836e');
      poly(c, [[92, 14], [160, 34], [214, 128], [120, 128], [110, 60]], '#6f6153');
    } },
    lamp: { w: 260, h: 520, world: 1150, draw(c) { lampPost(c, false); }, glow: [0.29, 0.07] },
    lampR: { w: 260, h: 520, world: 1150, draw(c) { lampPost(c, true); }, glow: [-0.29, 0.07] },
    chevR: { w: 200, h: 220, world: 640, draw(c) { chev(c, 1); } },
    chevL: { w: 200, h: 220, world: 640, draw(c) { chev(c, -1); } },
    pump: { w: 460, h: 340, world: 2300, draw(c) {
      c.fillStyle = '#4c4641'; c.fillRect(20, 322, 420, 16);
      poly(c, [[190, 322], [226, 110], [242, 110], [280, 322], [262, 322], [234, 150], [208, 322]], '#8c3b2c');
      c.fillStyle = '#8c3b2c'; c.fillRect(204, 230, 62, 10);
      c.save(); c.translate(234, 108); c.rotate(-0.16);
      rr(c, -170, -13, 330, 26, 5, '#b14a34');
      c.beginPath(); c.moveTo(-168, -34); c.quadraticCurveTo(-216, 10, -176, 64); c.lineTo(-150, 48); c.lineTo(-150, -26); c.closePath(); c.fillStyle = '#7a3022'; c.fill();
      c.restore();
      c.strokeStyle = '#2b2724'; c.lineWidth = 5;
      c.beginPath(); c.moveTo(46, 170); c.lineTo(46, 322); c.moveTo(386, 88); c.lineTo(360, 262); c.stroke();
      rr(c, 312, 236, 88, 86, 8, '#5d5650'); c.beginPath(); c.arc(356, 262, 38, 0, 7); c.fillStyle = '#3b3632'; c.fill();
    } },
    block: { w: 360, h: 620, world: 2900, draw(c) { building(c, '#c2a47c', 8, 5); }, emissive(c) { windows(c, 8, 5, 3); } },
    block2: { w: 360, h: 480, world: 2900, draw(c) { building(c, '#a9988a', 6, 6); }, emissive(c) { windows(c, 6, 6, 8); } },
    fir: { w: 240, h: 420, world: 1050, draw(c) {
      c.fillStyle = '#4d3b2c'; c.fillRect(110, 370, 20, 50);
      for (let k = 0; k < 5; k++) {
        const y = 10 + k * 66, w = 38 + k * 19, h = 120;
        poly(c, [[120, y], [120 + w, y + h], [120 - w, y + h]], k % 2 ? '#2f5a4c' : '#284f43');
        poly(c, [[120, y], [120 + w * 0.62, y + h * 0.62], [120 + w * 0.2, y + h * 0.52], [120 - w * 0.12, y + h * 0.7], [120 - w * 0.62, y + h * 0.62]], '#eef4f8');
      }
    } },
    snowRock: { w: 260, h: 170, world: 900, draw(c) {
      poly(c, [[6, 168], [40, 74], [110, 22], [196, 50], [254, 168]], '#76808c');
      poly(c, [[110, 22], [196, 50], [254, 168], [150, 168], [134, 86]], '#565f6b');
      poly(c, [[40, 74], [110, 22], [196, 50], [214, 88], [170, 70], [138, 92], [104, 66], [70, 96]], '#f3f7fa');
    } },
    pole: { w: 30, h: 220, world: 90, draw(c) { for (let k = 0; k < 6; k++) { c.fillStyle = k % 2 ? '#1d2027' : '#f07a24'; c.fillRect(9, 6 + k * 36, 12, 36); } } },
    pylon: { w: 420, h: 520, world: 1900, draw(c) {
      c.strokeStyle = '#4a525e'; c.lineWidth = 10; c.beginPath(); c.moveTo(150, 518); c.lineTo(204, 70); c.lineTo(258, 518); c.moveTo(176, 300); c.lineTo(232, 300); c.stroke();
      c.lineWidth = 12; c.beginPath(); c.moveTo(90, 70); c.lineTo(318, 70); c.stroke();
      c.strokeStyle = '#2a2f38'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 52); c.lineTo(420, 80); c.stroke();
      c.lineWidth = 6; c.beginPath(); c.moveTo(110, 66); c.lineTo(110, 150); c.stroke(); rr(c, 60, 150, 100, 84, 14, '#c8102e'); rr(c, 72, 164, 76, 34, 5, '#cfe3ee');
    } },
    chalet: { w: 520, h: 400, world: 2300, draw(c) {
      c.fillStyle = '#8a5a3a'; c.fillRect(70, 180, 380, 218);
      c.fillStyle = '#74492e'; for (let y = 200; y < 390; y += 26) c.fillRect(70, y, 380, 4);
      c.fillStyle = '#b8ab9c'; c.fillRect(70, 330, 380, 68);
      poly(c, [[70, 182], [260, 60], [450, 182]], '#9b6843');
      poly(c, [[10, 200], [260, 16], [510, 200], [486, 226], [260, 66], [34, 226]], '#eef4f8');
      for (const [x, y] of [[110, 232], [215, 232], [320, 232], [220, 128]]) { rr(c, x, y, 80, 62, 3, '#f0e6d6'); rr(c, x + 7, y + 7, 66, 48, 2, '#3a4854'); }
    }, emissive(c) { for (const [x, y] of [[110, 232], [320, 232], [220, 128]]) rr(c, x + 7, y + 7, 66, 48, 2, '#ffcf87'); } },
    lantern: { w: 120, h: 330, world: 520, draw(c) {
      c.fillStyle = '#33302e'; c.fillRect(54, 96, 12, 234); rr(c, 40, 306, 40, 24, 4, '#33302e');
      poly(c, [[34, 40], [86, 40], [76, 98], [44, 98]], '#e9c88a'); poly(c, [[26, 42], [60, 8], [94, 42]], '#33302e');
      c.fillRect(57, 40, 5, 58); c.fillRect(40, 94, 40, 6);
    }, glow: [0, 0.21] },
    house: { w: 460, h: 520, world: 1650, draw(c) { stoneHouse(c, '#cdb088', false); }, emissive(c) { houseLights(c, 3); } },
    house2: { w: 460, h: 520, world: 1650, draw(c) { stoneHouse(c, '#b99a74', true); }, emissive(c) { houseLights(c, 5); } },
    tower: { w: 420, h: 760, world: 2700, draw(c) {
      const g = c.createLinearGradient(70, 0, 350, 0); g.addColorStop(0, '#d2b48a'); g.addColorStop(0.55, '#bd9d73'); g.addColorStop(1, '#8b7050');
      c.fillStyle = g; c.fillRect(80, 40, 250, 720); c.fillStyle = '#8b7050'; c.fillRect(318, 60, 62, 700);
      c.fillStyle = 'rgba(80,60,40,.28)'; for (let y = 60; y < 760; y += 18) c.fillRect(80, y, 250, y < 420 ? 7 : 3);
      c.fillStyle = '#d9bd95'; c.fillRect(74, 30, 262, 16);
      for (const y of [150, 280, 410, 540]) rr(c, 192, y, 22, 46, [11, 11, 0, 0], '#3b2f26');
    } },
    adSea: ad('adSea', '#1f6f78', '#f4efe4'),
    adTea: ad('adTea', '#8f2d23', '#f7d9a0'),
    adRoad: ad('adRoad', '#e2a72e', '#1c1c21'),
  };
  function lampPost(c, flip) {
    c.save(); if (flip) { c.translate(260, 0); c.scale(-1, 1); }
    c.strokeStyle = '#3d4148'; c.lineWidth = 11; c.lineCap = 'round';
    c.beginPath(); c.moveTo(60, 518); c.lineTo(60, 80); c.quadraticCurveTo(64, 26, 130, 24); c.lineTo(190, 26); c.stroke();
    rr(c, 170, 20, 72, 14, 6, '#50555d'); rr(c, 178, 32, 56, 6, 3, '#ffe9b8'); c.restore();
  }
  function chev(c, d) {
    c.fillStyle = '#55555c'; c.fillRect(40, 130, 10, 90); c.fillRect(150, 130, 10, 90);
    rr(c, 4, 10, 192, 128, 8, '#f4efe4');
    c.save(); c.translate(100, 74); c.scale(d, 1);
    for (const x of [-72, -8]) poly(c, [[x, -50], [x + 32, -50], [x + 74, 0], [x + 32, 50], [x, 50], [x + 42, 0]], '#c8102e');
    c.restore();
  }
  function building(c, col, rows, cols) {
    const h = c.canvas.height;
    c.fillStyle = col; c.fillRect(20, 14, 320, h - 14);
    c.fillStyle = shade(col, -0.22); c.fillRect(276, 14, 64, h - 14);
    c.fillStyle = shade(col, 0.25); c.fillRect(12, 8, 336, 14);
    eachWin(h, rows, cols, (x, y, w, hh) => {
      rr(c, x - 3, y - 4, w + 6, hh + 10, [w / 2, w / 2, 2, 2], shade(col, -0.12));
      rr(c, x, y, w, hh, [w / 2, w / 2, 0, 0], '#3a4854');
    });
  }
  function eachWin(h, rows, cols, fn) {
    const cw = 320 / cols, rh = (h - 60) / rows;
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) fn(20 + k * cw + cw * 0.24, 36 + r * rh, cw * 0.52, rh * 0.62, r * cols + k);
  }
  function windows(c, rows, cols, seed) {
    eachWin(c.canvas.height, rows, cols, (x, y, w, hh, i) => {
      if ((i * 7 + seed * 5) % 11 < 5) rr(c, x, y, w, hh, [w / 2, w / 2, 0, 0], i % 3 ? '#ffcf87' : '#ffe6b5');
    });
  }
  function stoneHouse(c, col, balcony) {
    c.fillStyle = col; c.fillRect(20, 40, 420, 480);
    c.fillStyle = shade(col, -0.16);
    for (let y = 60, k = 0; y < 520; y += 30, k++) { c.fillRect(20, y, 420, 2); for (let x = 20 + (k % 2) * 35; x < 440; x += 70) c.fillRect(x, y, 2, 30); }
    c.fillStyle = shade(col, 0.22); c.fillRect(8, 26, 444, 18); c.fillStyle = shade(col, -0.3); c.fillRect(20, 44, 420, 6);
    for (const x of [60, 185, 310]) { rr(c, x - 8, 92, 106, 134, [53, 53, 0, 0], shade(col, 0.15)); rr(c, x, 100, 90, 126, [45, 45, 0, 0], '#3a4854'); c.fillStyle = shade(col, -0.3); c.fillRect(x + 43, 100, 4, 126); }
    if (balcony) { // carved wooden balcony
      rr(c, 150, 210, 160, 22, 3, '#6b4326'); c.fillStyle = '#7d5130'; c.fillRect(156, 110, 148, 100);
      for (let x = 164; x < 300; x += 34) rr(c, x, 120, 26, 78, [13, 13, 0, 0], '#4b6473');
      poly(c, [[142, 112], [318, 112], [300, 88], [160, 88]], '#5a371f');
    }
    rr(c, 178, 330, 104, 190, [52, 52, 0, 0], '#5a371f'); rr(c, 226, 340, 4, 180, 0, '#3d2412');
    for (const x of [56, 326]) rr(c, x, 340, 78, 90, [39, 39, 0, 0], '#3a4854');
  }
  function houseLights(c, seed) {
    [[60, 100, 90, 126], [185, 100, 90, 126], [310, 100, 90, 126], [56, 340, 78, 90], [326, 340, 78, 90]].forEach(([x, y, w, h], i) => {
      if ((i * 3 + seed) % 5 < 3 && !(seed === 5 && i === 1)) rr(c, x, y, w, h, [w / 2, w / 2, 0, 0], i % 2 ? '#ffcf87' : '#ffe0a8');
    });
  }
  function ad(key, bg, fg) {
    return { w: 520, h: 360, world: 1900, draw(c) {
      c.fillStyle = '#4a4a50'; c.fillRect(100, 220, 16, 140); c.fillRect(404, 220, 16, 140);
      rr(c, 0, 6, 520, 226, 6, '#2c2c32'); rr(c, 10, 16, 500, 206, 3, bg);
      c.fillStyle = fg; c.textAlign = 'center'; c.font = 'italic 700 118px "Barlow Condensed", sans-serif'; c.fillText(t(key + 'Title'), 260, 138, 460);
      c.font = '600 44px "Barlow Condensed", sans-serif'; c.fillText(t(key + 'Text'), 260, 194, 460);
    } };
  }

  /* ---------- Cache ---------- */
  function bake(key, w, h, level, draw, emissive) {
    const id = key + '@' + level;
    let cv = cache.get(id);
    if (cv) return cv;
    cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d');
    draw(c);
    const n = level / (LEVELS - 1);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = `rgba(9,15,32,${(n * 0.66).toFixed(3)})`; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    if (emissive) { c.globalAlpha = typeof emissive.min === 'number' ? 1 : Math.max(0, (n - 0.25) / 0.75); emissive(c, n); c.globalAlpha = 1; }
    cache.set(id, cv);
    return cv;
  }
  const level = night => Math.round(Math.max(0, Math.min(1, night)) * (LEVELS - 1));

  function prop(type, night) {
    const p = P[type];
    return { img: bake(type, p.w, p.h, level(night), p.draw, p.emissive), glow: p.glow, world: p.world, ratio: p.h / p.w };
  }
  function car(kind, color, lean, night) {
    const l = lean < -0.3 ? -1 : lean > 0.3 ? 1 : 0;
    const base = BODIES[kind] ? racer(kind, color) : civil(kind, color);
    const li = LIGHTS[kind] || civilLights(kind);
    const em = c => li(c); em.min = 1;
    return bake(`${kind}${color}${l}`, 400, 260, level(night), c => base(c, l), em);
  }

  // Some sprites carry text, so they are baked again after a language change
  root.I18n.onChange(() => cache.clear());

  /* Drops baked sprites once there are many of them; called between races */
  function trim() { if (cache.size > 160) cache.clear(); }

  root.Sprites = { trim, prop, car, glow, shade, poly };
})(window);
