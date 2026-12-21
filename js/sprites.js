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
  function sportCar(color) {
    return (c, lean) => {
      const s = lean * 20;
      glowShadow(c);
      // wheels
      for (const x of [44, 290]) rr(c, x, 158, 66, 84, 12, '#131317');
      // body paint
      const body = c.createLinearGradient(0, 96, 0, 215);
      body.addColorStop(0, shade(color, 0.28)); body.addColorStop(0.35, color); body.addColorStop(1, shade(color, -0.45));
      // cabin
      poly(c, [[104 + s, 104], [134 + s * 1.7, 40], [266 + s * 1.7, 40], [296 + s, 104]], shade(color, -0.3));
      poly(c, [[136 + s * 1.7, 34], [264 + s * 1.7, 34], [270 + s * 1.7, 46], [130 + s * 1.7, 46]], color);
      const glass = c.createLinearGradient(0, 48, 0, 104);
      glass.addColorStop(0, '#0f1a24'); glass.addColorStop(1, '#4b6473');
      poly(c, [[122 + s, 102], [144 + s * 1.7, 50], [256 + s * 1.7, 50], [278 + s, 102]], glass);
      // body
      c.beginPath();
      c.moveTo(38, 200); c.lineTo(34, 140); c.quadraticCurveTo(40 + s * 0.6, 102, 92 + s * 0.8, 98);
      c.lineTo(308 + s * 0.8, 98); c.quadraticCurveTo(360 + s * 0.6, 102, 366, 140);
      c.lineTo(362, 200); c.closePath(); c.fillStyle = body; c.fill();
      // stripes
      c.globalAlpha = 0.9;
      const st = color === '#e9e4d8' ? '#c8102e' : '#f4efe4';
      poly(c, [[178 + s, 98], [192 + s, 98], [190, 136], [174, 136]], st);
      poly(c, [[208 + s, 98], [222 + s, 98], [226, 136], [210, 136]], st);
      c.globalAlpha = 1;
      // spoiler
      rr(c, 84 + s, 84, 10, 24, 2, '#17171b'); rr(c, 306 + s, 84, 10, 24, 2, '#17171b');
      rr(c, 46 + s, 74, 308, 14, 5, shade(color, -0.2));
      rr(c, 46 + s, 74, 308, 5, 4, shade(color, 0.35));
      // rear panel
      rr(c, 52, 134, 296, 38, 8, '#1a1a1f');
      rr(c, 164, 142, 72, 22, 3, '#ece8dc');
      c.fillStyle = '#23232a'; c.font = '700 16px "Barlow Condensed", sans-serif'; c.textAlign = 'center';
      c.fillText('10 · AZ', 200, 159);
      // diffuser
      poly(c, [[62, 196], [338, 196], [318, 226], [82, 226]], '#17171b');
      for (let i = 0; i < 5; i++) poly(c, [[134 + i * 32, 200], [138 + i * 32, 200], [137 + i * 32, 224], [133 + i * 32, 224]], '#3a3a42');
      for (const x of [98, 302]) { c.beginPath(); c.arc(x, 208, 10, 0, 7); c.fillStyle = '#9a9a9f'; c.fill(); c.beginPath(); c.arc(x, 208, 7, 0, 7); c.fillStyle = '#0b0b0d'; c.fill(); }
    };
  }
  function glowShadow(c) {
    c.save(); c.translate(200, 238); c.scale(1, 0.1); glow(c, 0, 0, 200, '0,0,0', 0.75); c.restore();
  }
  const sportLights = c => {
    for (const x of [60, 264]) { rr(c, x, 143, 76, 14, 6, '#ff2d2d'); rr(c, x + 6, 146, 64, 5, 2, '#ffb3a6'); }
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
    const base = kind === 'sport' ? sportCar(color) : civil(kind, color);
    const li = kind === 'sport' ? sportLights : civilLights(kind);
    const em = c => li(c); em.min = 1;
    return bake(`${kind}${color}${l}`, 400, 260, level(night), c => base(c, l), em);
  }

  // Some sprites carry text, so they are baked again after a language change
  root.I18n.onChange(() => cache.clear());

  root.Sprites = { prop, car, glow, shade, poly };
})(window);
