/* Pseudo-3D road, sky and Baku skyline. Each lap is a time of day: sunset → dusk → night. */
(function (root) {
  'use strict';
  const { SEG, MAX_SPEED, LAPS, mod, clamp, lerp } = root.Race;
  const S = root.Sprites;

  const ROAD = 1800, CAM_H = 1150, DEPTH = 0.84, DRAW = 230;
  const PLAYER_Z = CAM_H * DEPTH * 1.32;

  // Three moments per track, one for each lap
  const SKIES = {
    coast: [
      { top: [62, 112, 138], mid: [226, 160, 106], hor: [248, 205, 146], sandA: [201, 165, 112], sandB: [190, 153, 101], roadA: [92, 91, 98], roadB: [87, 86, 93], sil: [142, 108, 98], sea: [110, 142, 146], night: 0 },
      { top: [30, 48, 84], mid: [150, 82, 92], hor: [222, 138, 104], sandA: [134, 108, 88], sandB: [125, 100, 81], roadA: [60, 61, 74], roadB: [56, 57, 69], sil: [66, 54, 74], sea: [84, 82, 104], night: 0.55 },
      { top: [6, 11, 26], mid: [15, 30, 56], hor: [36, 60, 88], sandA: [44, 45, 54], sandB: [39, 40, 49], roadA: [34, 36, 46], roadB: [31, 33, 42], sil: [12, 20, 38], sea: [20, 38, 60], night: 1 },
    ],
    mountain: [
      { top: [44, 108, 176], mid: [128, 184, 220], hor: [214, 233, 242], sandA: [240, 245, 249], sandB: [228, 236, 243], roadA: [104, 110, 120], roadB: [98, 104, 114], sil: [120, 148, 176], sea: [190, 210, 222], night: 0 },
      { top: [58, 74, 136], mid: [206, 138, 160], hor: [252, 204, 176], sandA: [226, 206, 214], sandB: [214, 194, 206], roadA: [88, 86, 102], roadB: [82, 80, 96], sil: [128, 104, 146], sea: [196, 168, 180], night: 0.3 },
      { top: [10, 18, 46], mid: [32, 48, 92], hor: [82, 98, 140], sandA: [96, 110, 146], sandB: [86, 100, 136], roadA: [46, 50, 68], roadB: [42, 46, 64], sil: [34, 46, 82], sea: [70, 84, 122], night: 0.85 },
    ],
    oldcity: [
      { top: [84, 136, 160], mid: [236, 190, 120], hor: [250, 222, 160], sandA: [196, 172, 134], sandB: [186, 162, 124], roadA: [126, 114, 102], roadB: [118, 106, 95], sil: [170, 134, 104], sea: [196, 166, 128], night: 0 },
      { top: [38, 42, 88], mid: [168, 90, 82], hor: [236, 152, 92], sandA: [134, 108, 90], sandB: [125, 100, 83], roadA: [82, 74, 78], roadB: [76, 68, 72], sil: [82, 58, 70], sea: [120, 86, 80], night: 0.6 },
      { top: [8, 10, 28], mid: [30, 28, 58], hor: [74, 56, 74], sandA: [56, 50, 58], sandB: [50, 45, 53], roadA: [48, 45, 54], roadB: [43, 41, 49], sil: [24, 22, 42], sea: [46, 40, 58], night: 1 },
    ],
  };
  const KERBS = { coast: [[200, 28, 46], [240, 234, 220]], mountain: [[240, 122, 36], [246, 246, 242]], oldcity: [[150, 126, 98], [206, 186, 152]] };
  const rgb = (a, al) => (al == null ? `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})` : `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${al})`);
  const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

  /* t: 0..2, one step per lap */
  function skyAt(track, weather, t) {
    const set = SKIES[track], i = Math.min(1, Math.floor(t)), f = t - i, a = set[i], b = set[i + 1], o = {};
    for (const k in a) o[k] = Array.isArray(a[k]) ? mix(a[k], b[k], f) : lerp(a[k], b[k], f);
    if (weather !== 'clear') {
      // Overcast: colours move towards grey, brighter by day than at night
      const l = 1 - o.night * 0.78, grey = weather === 'rain' ? [104 * l, 116 * l, 128 * l] : [186 * l, 192 * l, 196 * l], k = weather === 'rain' ? 0.68 : 0.8;
      for (const c of ['top', 'mid', 'hor', 'sea']) o[c] = mix(o[c], grey, k);
      for (const c of ['sil', 'sandA', 'sandB']) o[c] = mix(o[c], grey, k * 0.45);
      if (weather === 'rain') for (const c of ['roadA', 'roadB']) o[c] = mix(o[c].map(v => v * 0.72), o.hor, 0.16);
      o.night = Math.max(o.night, weather === 'rain' ? 0.35 : 0.15);
      o.overcast = true;
    }
    return o;
  }

  /* The skyline is prepared as two masks: buildings and lit windows */
  const PANO_W = 2400, PANO_H = 300;
  const panos = {};
  function makePano(track) {
    const mk = () => { const c = document.createElement('canvas'); c.width = PANO_W; c.height = PANO_H; return c; };
    const sil = mk(), lit = mk(), c = sil.getContext('2d'), l = lit.getContext('2d');
    const r = root.Race.rng(77);
    c.fillStyle = '#fff';
    if (track === 'mountain') paintPeaks(c, l, r);
    else if (track === 'oldcity') paintOldTown(c, l, r);
    else paintBay(c, l, r);
    return { sil, lit, tint: mk(), key: '' };
  }

  function paintBay(c, l, r) {
    // hills
    c.globalAlpha = 0.45; c.beginPath(); c.moveTo(0, PANO_H);
    for (let x = 0; x <= PANO_W; x += 8) { const a = x / PANO_W * Math.PI * 2; c.lineTo(x, PANO_H - 46 - 26 * Math.sin(a * 2) - 14 * Math.sin(a * 5 + 1)); }
    c.lineTo(PANO_W, PANO_H); c.fill(); c.globalAlpha = 1;
    // buildings
    for (let x = 60; x < 1240;) {
      const w = 22 + r() * 40, h = 26 + r() * 74;
      c.fillRect(x, PANO_H - h, w, h);
      for (let wy = PANO_H - h + 6; wy < PANO_H - 8; wy += 8) for (let wx = x + 4; wx < x + w - 5; wx += 7) {
        if (r() < 0.34) { l.fillStyle = r() < 0.75 ? '#ffd08a' : '#cfe3ff'; l.fillRect(wx, wy, 3, 4); }
      }
      x += w + r() * 14;
    }
    // three flame-shaped towers
    const flame = (x, h, w, dir) => {
      const y = PANO_H, path = k => { k.beginPath(); k.moveTo(x - w, y); k.bezierCurveTo(x - w * 1.5, y - h * 0.5, x - w * 0.5 * dir, y - h * 0.72, x + w * 0.5 * dir, y - h); k.bezierCurveTo(x + w * (dir > 0 ? 1.2 : 0.4), y - h * 0.62, x + w * 1.5, y - h * 0.4, x + w, y); k.closePath(); };
      path(c); c.fill();
      l.save(); path(l); l.clip();
      const g = l.createLinearGradient(0, y - h, 0, y); g.addColorStop(0, '#ffcf5c'); g.addColorStop(0.5, '#f0702c'); g.addColorStop(1, '#8c2418');
      l.fillStyle = g; for (let yy = y - h; yy < y; yy += 5) l.fillRect(x - w * 2, yy, w * 4, 3);
      l.restore();
    };
    flame(560, 208, 25, 1); flame(634, 178, 24, -1); flame(700, 190, 23, 1);
    // TV tower
    c.fillRect(936, PANO_H - 236, 5, 236); c.fillRect(929, PANO_H - 158, 19, 14); c.fillRect(932, PANO_H - 120, 13, 120);
    l.fillStyle = '#ff5a4a'; l.fillRect(935, PANO_H - 238, 7, 6); l.fillRect(931, PANO_H - 152, 15, 3);
    // offshore rigs
    for (const x of [1560, 1720, 2080]) {
      c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath();
      c.moveTo(x - 16, PANO_H - 14); c.lineTo(x, PANO_H - 78); c.lineTo(x + 16, PANO_H - 14);
      for (let k = 1; k < 5; k++) { const y = PANO_H - 14 - k * 12, w = 16 * (1 - k * 12 / 64); c.moveTo(x - w, y); c.lineTo(x + w, y); }
      c.stroke(); c.fillRect(x - 28, PANO_H - 18, 56, 8); c.fillRect(x - 22, PANO_H - 12, 4, 12); c.fillRect(x + 18, PANO_H - 12, 4, 12);
      l.fillStyle = '#ffd08a'; l.fillRect(x - 2, PANO_H - 82, 5, 5); l.fillRect(x - 20, PANO_H - 16, 4, 3); l.fillRect(x + 16, PANO_H - 16, 4, 3);
    }
  }

  /* Mountain ridges; lighter layers stand further back */
  function paintPeaks(c, l, r) {
    for (const [alpha, base, amp, step] of [[0.4, 150, 120, 150], [0.7, 90, 100, 110], [1, 30, 60, 80]]) {
      c.globalAlpha = alpha; c.beginPath(); c.moveTo(0, PANO_H);
      const n = Math.round(PANO_W / step), h = Array.from({ length: n }, (_, k) => base + (k % 2 ? amp * (0.45 + r() * 0.55) : amp * r() * 0.3));
      for (let k = 0; k <= n; k++) { const y = h[k % n]; c.lineTo(k * PANO_W / n, PANO_H - y); if (k < n) c.lineTo((k + 0.5) * PANO_W / n, PANO_H - (y + h[(k + 1) % n]) / 2 - r() * 14); }
      c.lineTo(PANO_W, PANO_H); c.fill();
    }
    c.globalAlpha = 1;
    l.fillStyle = '#ffd08a'; for (let k = 0; k < 40; k++) l.fillRect(500 + r() * 700, PANO_H - 4 - r() * 18, 3, 3);
  }

  /* Domes, minarets and flat roofs with the modern towers behind */
  function paintOldTown(c, l, r) {
    c.globalAlpha = 0.45; for (const [x, h] of [[1500, 210], [1566, 180], [1626, 196]]) { c.beginPath(); c.moveTo(x - 24, PANO_H); c.quadraticCurveTo(x - 40, PANO_H - h * 0.5, x + 8, PANO_H - h); c.quadraticCurveTo(x + 44, PANO_H - h * 0.45, x + 24, PANO_H); c.fill(); }
    c.globalAlpha = 1;
    for (let x = 0; x < PANO_W;) {
      const w = 30 + r() * 46, h = 24 + r() * 44, kind = r();
      c.fillRect(x, PANO_H - h, w, h);
      if (kind < 0.22) { c.beginPath(); c.ellipse(x + w / 2, PANO_H - h, w * 0.4, w * 0.42, 0, Math.PI, 0); c.fill(); c.fillRect(x + w / 2 - 1, PANO_H - h - w * 0.42 - 12, 2, 12); }
      else if (kind < 0.34) { c.fillRect(x + w / 2 - 6, PANO_H - h - 86, 12, 86); c.fillRect(x + w / 2 - 10, PANO_H - h - 66, 20, 6); c.beginPath(); c.moveTo(x + w / 2 - 7, PANO_H - h - 86); c.lineTo(x + w / 2, PANO_H - h - 112); c.lineTo(x + w / 2 + 7, PANO_H - h - 86); c.fill(); }
      for (let k = 0; k < 4; k++) if (r() < 0.5) { l.fillStyle = '#ffcf87'; l.fillRect(x + 5 + r() * (w - 12), PANO_H - 8 - r() * (h - 12), 4, 6); }
      x += w + (r() < 0.2 ? 6 : 0);
    }
    c.fillRect(700, PANO_H - 170, 62, 170); c.fillRect(696, PANO_H - 176, 70, 8); c.fillRect(760, PANO_H - 150, 14, 150);
  }

  function create(canvas) {
    const ctx = canvas.getContext('2d', { alpha: false });
    let W = 0, H = 0, FX = 0, FY = 0;
    let bgX = 0, sparks = [], shake = 0, stars = null;
    const pts = Array.from({ length: DRAW + 1 }, () => ({ x: 0, y: 0, w: 0, s: 0, clip: 0 }));
    const drops = Array.from({ length: 170 }, () => ({ x: Math.random(), y: Math.random(), z: 0.4 + Math.random() * 0.6 }));
    let pano = null, road = ROAD;

    function resize() {
      const cw = canvas.clientWidth || innerWidth, ch = canvas.clientHeight || innerHeight;
      const k = Math.min(devicePixelRatio || 1, 1600 / Math.max(cw, ch), 2);
      W = canvas.width = Math.max(2, Math.round(cw * k)); H = canvas.height = Math.max(2, Math.round(ch * k));
      FX = W > H ? W * 0.5 : Math.min(W * 0.95, H * 0.5); FY = H * 0.5;
      const r = root.Race.rng(5); stars = Array.from({ length: 130 }, () => [r() * W, r() * H * 0.42, r() * 1.4 + 0.5, r()]);
    }

    function background(sky, slope) {
      const hy = Math.round(H * 0.5 + clamp(slope, -0.1, 0.1) * H);
      const g = ctx.createLinearGradient(0, 0, 0, hy);
      g.addColorStop(0, rgb(sky.top)); g.addColorStop(0.68, rgb(sky.mid)); g.addColorStop(1, rgb(sky.hor));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, hy + 1);
      const n = sky.night;
      if (n > 0.4 && !sky.overcast) { ctx.fillStyle = '#fff'; for (const [x, y, s, a] of stars) { ctx.globalAlpha = (n - 0.4) * 1.4 * (0.3 + a * 0.6); ctx.fillRect(x, y, s, s); } ctx.globalAlpha = 1; }

      const scale = H / 900 * 1.15, pw = PANO_W * scale, ph = PANO_H * scale;
      const off = mod(bgX * pw, pw);
      // the sun moves with the panorama
      const sx = mod(1900 * scale - off + pw * 0.25, pw) - pw * 0.25;
      if (n < 0.75 && !sky.overcast) {
        const sy = hy - H * 0.09 + n * H * 0.2, R = H * 0.055;
        S.glow(ctx, sx, sy, H * 0.42, '255,226,160', 0.6 * (1 - n));
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, hy); ctx.clip();
        ctx.beginPath(); ctx.arc(sx, sy, R, 0, 7); ctx.fillStyle = n < 0.3 ? '#fff1cf' : '#ffb877'; ctx.fill(); ctx.restore();
      }
      // strip of sea
      ctx.fillStyle = rgb(sky.sea); ctx.fillRect(0, hy - 12 * scale, W, 13 * scale);

      const key = sky.sil.map(v => v | 0).join();
      if (pano.key !== key) {
        const t = pano.tint.getContext('2d');
        t.globalCompositeOperation = 'copy'; t.drawImage(pano.sil, 0, 0);
        t.globalCompositeOperation = 'source-in'; t.fillStyle = rgb(sky.sil); t.fillRect(0, 0, PANO_W, PANO_H);
        pano.key = key;
      }
      for (let x = -off; x < W; x += pw) {
        ctx.drawImage(pano.tint, x, hy - ph, pw + 1, ph);
        if (n > 0.25) { ctx.globalAlpha = (n - 0.25) / 0.75; ctx.drawImage(pano.lit, x, hy - ph, pw + 1, ph); ctx.globalAlpha = 1; }
      }
      if (sky.overcast) { const v = ctx.createLinearGradient(0, hy - ph, 0, hy); v.addColorStop(0, rgb(sky.hor, 0)); v.addColorStop(1, rgb(sky.hor, 0.8)); ctx.fillStyle = v; ctx.fillRect(0, hy - ph, W, ph); }
      ctx.fillStyle = rgb(mix(sky.hor, sky.sandA, 0.45)); ctx.fillRect(0, hy, W, H - hy);
    }

    function quad(x1, y1, w1, x2, y2, w2, fill) {
      ctx.fillStyle = fill; ctx.beginPath();
      ctx.moveTo(x1 - w1, y1); ctx.lineTo(x1 + w1, y1); ctx.lineTo(x2 + w2, y2); ctx.lineTo(x2 - w2, y2); ctx.fill();
    }

    function draw(race, dt, demo) {
      const { track, player: p, L } = race, segs = track.segs, N = segs.length;
      const pz = mod(p.z, L);
      const t = demo != null ? demo : clamp(p.z / (L * LAPS), 0, 1) * 2;
      const sky = skyAt(track.id, race.weather, clamp(t, 0, 2)), n = sky.night;
      road = ROAD * track.width;
      const kerb = KERBS[track.id];
      const fogAt = i => race.weather === 'fog' ? clamp((i / DRAW - 0.03) / 0.3, 0, 1) ** 0.8 : race.weather === 'rain' ? clamp((i / DRAW - 0.12) / 0.7, 0, 1) : clamp((i / DRAW - 0.35) / 0.65, 0, 1) ** 1.6;
      const pseg = race.segAt(p.z), pf = (pz % SEG) / SEG;
      const groundY = lerp(pseg.y1, pseg.y2, pf);
      const camY = groundY + CAM_H, camZ = pz - PLAYER_Z;
      const pct = p.speed / MAX_SPEED;
      bgX = mod(bgX + pseg.curve * pct * dt * 0.012, 1);
      shake = Math.max(0, shake - dt * 2.6);

      ctx.save();
      const offroad = Math.abs(p.x) > 1 && p.speed > 800;
      const amp = shake * shake * H * 0.02 + (offroad ? H * 0.003 : 0) + (p.boosting ? H * 0.0012 : 0);
      if (amp) ctx.translate(Math.round((Math.random() - 0.5) * amp), Math.round((Math.random() - 0.5) * amp));
      const slope = (segs[(pseg.i + 24) % N].y1 - groundY) / (24 * SEG);
      pano = panos[track.id] || (panos[track.id] = makePano(track.id));
      background(sky, slope * 0.55);

      const baseI = Math.floor(camZ / SEG), basePct = mod(camZ, SEG) / SEG;
      const camX = p.x * road * 0.92;
      const fogC = mix(sky.hor, sky.sandA, 0.45);
      let x = 0, dx = -(segs[mod(baseI, N)].curve * basePct), maxY = H + 2;
      const cam = (o, wy, i, xo) => {
        const z = i * SEG - basePct * SEG; const s = DEPTH / Math.max(1, z);
        o.s = s; o.x = W / 2 + s * (xo - camX) * FX; o.y = Math.round(FY - s * (wy - camY) * FY); o.w = s * road * FX;
      };
      // Road: near to far
      cam(pts[0], segs[mod(baseI, N)].y1, 0.6, 0);
      for (let i = 0; i < DRAW; i++) {
        const sg = segs[mod(baseI + i, N)], a = pts[i], b = pts[i + 1];
        x += dx; dx += sg.curve;
        cam(b, sg.y2, i + 1, x);
        a.clip = maxY;
        if (b.y >= a.y || b.y >= maxY) continue;
        const band = Math.floor(sg.i / 4) % 2;
        const y1 = Math.min(a.y, H + 400);
        ctx.fillStyle = rgb(band ? sky.sandA : sky.sandB); ctx.fillRect(-20, b.y, W + 40, Math.min(y1, maxY) - b.y);
        const dim = 1 - n * 0.55;
        quad(a.x, y1, a.w * 1.1, b.x, b.y, b.w * 1.1, rgb(kerb[band ? 0 : 1].map(v => v * dim)));
        quad(a.x, y1, a.w, b.x, b.y, b.w, rgb(band ? sky.roadA : sky.roadB));
        const line = rgb([236, 230, 214], 0.85 - n * 0.3);
        if (sg.i < 4) { // start line
          for (let k = 0; k < 16; k++) {
            const l = -1 + k / 8, f = (k + sg.i) % 2 ? '#f4efe4' : '#1b1b20';
            S.poly(ctx, [[a.x + a.w * l, y1], [a.x + a.w * (l + 0.125), y1], [b.x + b.w * (l + 0.125), b.y], [b.x + b.w * l, b.y]], f);
          }
        } else {
          for (const e of [-0.95, 0.95]) quad(a.x + a.w * e, y1, a.w * 0.012, b.x + b.w * e, b.y, b.w * 0.012, line);
          if (band) for (const e of [-0.33, 0.33]) quad(a.x + a.w * e, y1, a.w * 0.011, b.x + b.w * e, b.y, b.w * 0.011, line);
        }
        const fog = fogAt(i);
        if (fog > 0.01) { ctx.fillStyle = rgb(fogC, fog); ctx.fillRect(-20, b.y, W + 40, Math.min(y1, maxY) - b.y); }
        maxY = b.y;
      }

      // Headlights at night
      if (n > 0.3) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.translate(W / 2 + p.steer * W * 0.02, H * 0.86); ctx.scale(1, 0.62);
        S.glow(ctx, 0, -H * 0.18, FX * 0.62, '255,232,180', 0.24 * (n - 0.3) / 0.7); ctx.restore();
      }

      // Sort cars into segments
      const buckets = new Map();
      for (const c of race.cars) {
        const rel = mod(c.z - camZ, L);
        if (rel > (DRAW - 2) * SEG) continue;
        const k = Math.floor((rel + basePct * SEG) / SEG);
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push([c, (rel + basePct * SEG) / SEG - k]);
      }
      const playerSeg = Math.floor((PLAYER_Z + basePct * SEG) / SEG);

      // Objects: far to near
      for (let i = DRAW - 2; i > 1; i--) {
        const sg = segs[mod(baseI + i, N)], a = pts[i], b = pts[i + 1];
        const alpha = Math.min(clamp((DRAW - i) / 40, 0, 1), race.weather === 'clear' ? 1 : 1 - fogAt(i) * 0.96);
        if (alpha < 0.03) continue;
        if (track.wall) stoneWall(a, b, sg, sky, alpha);
        for (const o of sg.props) {
          if (o.type === 'arch') { archway(a, sky); continue; }
          const sp = S.prop(o.type, n);
          const w = a.s * sp.world * FX, h = w * sp.ratio;
          let px = a.x + a.w * o.x;
          if (o.type === 'lamp') px += w * 0.27; else if (o.type === 'lampR') px -= w * 0.27;
          if (px + w / 2 < 0 || px - w / 2 > W || w < 1.5) continue;
          clipped(sp.img, px - w / 2, a.y - h, w, h, a.clip, alpha);
          if (sp.glow && n > 0.1 && a.y - h * 0.9 < a.clip) {
            ctx.globalCompositeOperation = 'lighter';
            S.glow(ctx, px + w * sp.glow[0], a.y - h * (1 - sp.glow[1]), w * 0.55, '255,205,130', 0.62 * n * alpha);
            ctx.globalCompositeOperation = 'source-over';
          }
        }
        if (sg.i === 0) gantry(a, race);
        const list = buckets.get(i);
        if (list) {
          list.sort((m, k) => k[1] - m[1]);
          for (const [c, f] of list) {
            const s = lerp(a.s, b.s, f), cx = lerp(a.x + a.w * c.x, b.x + b.w * c.x, f), cy = lerp(a.y, b.y, f);
            const w = s * ROAD * 0.33 * FX, h = w * 0.65;
            if (w < 2 || cx + w < 0 || cx - w > W) continue;
            const lean = clamp((c.lean || 0) + (p.x - c.x) * -0.25 * clamp(w / 160, 0, 1) - 0 + sg.curve * 0.05, -1, 1);
            const img = S.car(c.body, c.color, lean, n);
            clipped(img, cx - w / 2, cy - h * 0.95, w, h, a.clip, alpha);
            if (n > 0.3 && cy < a.clip + 2) tail(cx, cy - h * 0.38, w, (n - 0.3) * 0.8);
            if (c.say && c.say.until > performance.now() && w > 26) bubble(c.say.text, cx, cy - h * 1.25, clamp(w * 0.32, 22, 70));
            if (c.kind !== 'traffic' && w > W * 0.045 && w < W * 0.3) label(c.name, cx, cy - h * 1.05, w, c.kind === 'remote');
          }
        }
        if (i === playerSeg) drawPlayer(p, n, dt, pct, sg, race);
      }

      if (race.weather === 'rain') precipitation(track.id === 'mountain', pct, dt, n);
      if (p.boosting) speedLines(pct);
      ctx.restore();
    }

    function clipped(img, x, y, w, h, clip, alpha) {
      const vis = Math.min(1, (clip - y) / h);
      if (vis <= 0) return;
      if (alpha < 1) ctx.globalAlpha = alpha;
      ctx.drawImage(img, 0, 0, img.width, img.height * vis, x, y, w, h * vis);
      ctx.globalAlpha = 1;
    }
    function tail(x, y, w, a) {
      ctx.globalCompositeOperation = 'lighter';
      S.glow(ctx, x - w * 0.27, y, w * 0.26, '255,40,30', a); S.glow(ctx, x + w * 0.27, y, w * 0.26, '255,40,30', a);
      ctx.globalCompositeOperation = 'source-over';
    }
    function bubble(text, x, y, s) {
      ctx.font = `${s}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(text, x, y);
    }
    function label(name, x, y, w, human) {
      const fs = clamp(w * 0.16, 11, 24);
      ctx.font = `600 ${fs}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center';
      const tw = ctx.measureText(name).width + fs;
      ctx.fillStyle = human ? '#f4efe4' : 'rgba(16,18,26,.72)'; ctx.fillRect(x - tw / 2, y - fs * 1.15, tw, fs * 1.3);
      ctx.fillStyle = human ? '#14161f' : '#f4efe4'; ctx.fillText(name, x, y - fs * 0.15);
    }
    /* Low wall along both sides of the old town streets */
    function stoneWall(a, b, sg, sky, alpha) {
      if (b.y >= a.y && a.y > a.clip) return;
      const dim = 1 - sky.night * 0.62, base = sg.i % 6 < 3 ? [186, 158, 120] : [176, 148, 111];
      ctx.globalAlpha = alpha;
      for (const side of [-1.3, 1.3]) {
        const ax = a.x + a.w * side, bx = b.x + b.w * side, ah = a.s * 330 * FY, bh = b.s * 330 * FY;
        const ay = Math.min(a.y, a.clip), by = Math.min(b.y, a.clip);
        if (a.y - ah > a.clip || (ax < -50 && bx < -50) || (ax > W + 50 && bx > W + 50)) continue;
        S.poly(ctx, [[ax, ay], [bx, by], [bx, b.y - bh], [ax, a.y - ah]], rgb(base.map(v => v * dim)));
        S.poly(ctx, [[ax, a.y - ah], [bx, b.y - bh], [bx, b.y - bh * 0.88], [ax, a.y - ah * 0.88]], rgb(base.map(v => Math.min(255, v * dim * 1.2))));
      }
      ctx.globalAlpha = 1;
    }

    /* Stone gate across the street */
    function archway(a, sky) {
      const w = a.w * 1.62, h = a.s * 2100 * FX, inW = a.w * 1.24, inH = h * 0.78;
      if (w < 6 || a.y - h > a.clip) return;
      const dim = 1 - sky.night * 0.62, y = a.y;
      ctx.save(); ctx.beginPath(); ctx.rect(-50, -H * 3, W + 100, a.clip + H * 3); ctx.clip();
      ctx.beginPath(); ctx.rect(a.x - w, y - h, w * 2, h);
      ctx.moveTo(a.x - inW, y); ctx.lineTo(a.x - inW, y - inH * 0.5); ctx.quadraticCurveTo(a.x - inW, y - inH * 0.86, a.x, y - inH); ctx.quadraticCurveTo(a.x + inW, y - inH * 0.86, a.x + inW, y - inH * 0.5); ctx.lineTo(a.x + inW, y); ctx.closePath();
      ctx.fillStyle = rgb([190 * dim, 162 * dim, 124 * dim]); ctx.fill('evenodd');
      ctx.fillStyle = rgb([206 * dim, 178 * dim, 138 * dim]);
      const m = w / 9; for (let k = 0; k < 9; k++) ctx.fillRect(a.x - w + k * m * 2, y - h - m * 0.8, m * 1.2, m * 0.82);
      ctx.restore();
    }

    /* Rain streaks, or snowflakes on the mountain track */
    function precipitation(snow, pct, dt, n) {
      ctx.fillStyle = ctx.strokeStyle = snow ? `rgba(255,255,255,${0.9 - n * 0.3})` : 'rgba(222,234,244,.6)';
      ctx.lineWidth = Math.max(1, W / 850); ctx.beginPath();
      for (const d of drops) {
        const out = (d.x - 0.5) * pct * (snow ? 1.4 : 0.8);
        d.x += out * dt * d.z; d.y += (snow ? 0.22 + pct * 0.5 : 2.1 + pct * 0.6) * d.z * dt;
        if (d.y > 1 || d.x < 0 || d.x > 1) { d.y = d.y > 1 ? d.y % 1 : Math.random(); d.x = Math.random(); }
        const x = d.x * W, y = d.y * H;
        if (snow) { const s = d.z * H * 0.006; ctx.moveTo(x + s, y); ctx.arc(x, y, s, 0, 7); } else { ctx.moveTo(x, y); ctx.lineTo(x + out * W * 0.04, y + H * 0.045 * d.z); }
      }
      if (snow) ctx.fill(); else ctx.stroke();
    }

    function gantry(a, race) {
      const w = a.w * 1.22, h = a.s * 1500 * FX, th = h * 0.24, post = w * 0.035;
      if (w < 3) return;
      const top = a.y - h;
      if (top > a.clip) return;
      ctx.save(); ctx.beginPath(); ctx.rect(-50, -H, W + 100, a.clip + H); ctx.clip();
      ctx.fillStyle = '#33363f'; ctx.fillRect(a.x - w, top, post, h); ctx.fillRect(a.x + w - post, top, post, h);
      ctx.fillStyle = '#c8102e'; ctx.fillRect(a.x - w, top, w * 2, th);
      const q = th / 4;
      if (q > 1) for (let k = 0; k * q < w * 2; k++) { ctx.fillStyle = k % 2 ? '#f4efe4' : '#1b1b20'; ctx.fillRect(a.x - w + k * q, top + th, Math.min(q, w * 2 - k * q), q); ctx.fillStyle = k % 2 ? '#1b1b20' : '#f4efe4'; ctx.fillRect(a.x - w + k * q, top + th + q, Math.min(q, w * 2 - k * q), q); }
      if (th > 9) {
        ctx.fillStyle = '#f4efe4'; ctx.textAlign = 'center'; ctx.font = `italic 700 ${th * 0.78}px "Barlow Condensed", sans-serif`;
        ctx.fillText(race.player.lapTimes.length >= LAPS - 1 ? root.I18n.t('gantryFinish') : root.I18n.t('gantryStart'), a.x, top + th * 0.78);
      }
      ctx.restore();
    }

    function drawPlayer(p, n, dt, pct, sg, race) {
      const s = DEPTH / PLAYER_Z, w = s * ROAD * 0.33 * FX, h = w * 0.65;
      const jig = p.speed > 200 ? Math.sin(race.time * 46) * h * 0.006 * (Math.abs(p.x) > 1 ? 4 : 1) : 0;
      const x = W / 2 + s * (p.x * ROAD * 0.08) * FX, y = FY + s * CAM_H * FY + jig;
      const img = S.car(p.body, p.color, p.speed > 300 ? p.steer : 0, n * 0.8);
      ctx.save(); ctx.translate(x, y); ctx.rotate(p.steer * pct * 0.018);
      ctx.drawImage(img, -w / 2, -h * 0.93, w, h);
      if (p.braking || n > 0.3) tail(0, -h * 0.36, w, p.braking ? 0.95 : (n - 0.3) * 0.6);
      if (p.boosting) {
        ctx.globalCompositeOperation = 'lighter';
        for (const e of [-0.255, 0.255]) { const f = 0.8 + Math.random() * 0.4; S.glow(ctx, w * e, -h * 0.13, w * 0.15 * f, '90,190,255', 0.95); S.glow(ctx, w * e, -h * 0.13, w * 0.06 * f, '255,255,255', 1); }
      }
      ctx.restore();
      if (p.say && p.say.until > performance.now()) bubble(p.say.text, x, y - h * 1.05, w * 0.26);
      // dust and sparks
      if (Math.abs(p.x) > 1 && p.speed > 1200) for (let k = 0; k < 2; k++) sparks.push({ x: x + (Math.random() - 0.5) * w, y: y - 4, vx: (Math.random() - 0.5) * w, vy: -h * (0.4 + Math.random()), r: w * (0.05 + Math.random() * 0.07), life: 0.6, dust: true });
      const next = [];
      for (const q of sparks) {
        q.life -= dt; if (q.life <= 0) continue;
        q.x += q.vx * dt; q.y += q.vy * dt; if (!q.dust) q.vy += H * 2.2 * dt; next.push(q);
        if (q.dust) { ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (1.8 - q.life), 0, 7); ctx.fillStyle = `rgba(${race.track.id === 'mountain' ? '235,242,248' : '190,160,120'},${q.life * 0.5 * (1 - n * 0.6)})`; ctx.fill(); }
        else { ctx.fillStyle = `rgba(255,${180 + Math.random() * 60 | 0},90,${Math.min(1, q.life * 3)})`; ctx.fillRect(q.x, q.y, q.r, q.r); }
      }
      sparks = next;
    }
    function speedLines(pct) {
      ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = Math.max(1, W / 900); ctx.beginPath();
      for (let k = 0; k < 26; k++) {
        const a = Math.random() * Math.PI * 2, r1 = 0.62 + Math.random() * 0.3, r2 = r1 + 0.1 + Math.random() * 0.2;
        ctx.moveTo(W / 2 + Math.cos(a) * W * r1, H / 2 + Math.sin(a) * H * r1); ctx.lineTo(W / 2 + Math.cos(a) * W * r2, H / 2 + Math.sin(a) * H * r2);
      }
      ctx.stroke();
    }
    function hit(hard) {
      shake = Math.max(shake, hard ? 1 : 0.45);
      const w = DEPTH / PLAYER_Z * ROAD * 0.33 * FX;
      for (let k = 0; k < (hard ? 26 : 8); k++) sparks.push({ x: W / 2 + (Math.random() - 0.5) * w, y: H * 0.8, vx: (Math.random() - 0.5) * W * 0.8, vy: -H * Math.random() * 0.8, r: 2 + Math.random() * W * 0.003, life: 0.3 + Math.random() * 0.4 });
    }

    resize();
    addEventListener('resize', resize);
    return { draw, hit, resize };
  }

  root.Renderer = { create };
})(window);
