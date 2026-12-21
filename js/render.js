/* Pseudo-3D road, sky and Baku skyline. Each lap is a time of day: sunset → dusk → night. */
(function (root) {
  'use strict';
  const { SEG, MAX_SPEED, LAPS, mod, clamp, lerp } = root.Race;
  const S = root.Sprites;

  const ROAD = 1800, CAM_H = 1150, DEPTH = 0.84, DRAW = 230;
  const PLAYER_Z = CAM_H * DEPTH * 1.32;

  const SKIES = [
    { top: [62, 112, 138], mid: [226, 160, 106], hor: [248, 205, 146], sandA: [201, 165, 112], sandB: [190, 153, 101], roadA: [92, 91, 98], roadB: [87, 86, 93], sil: [142, 108, 98], sea: [110, 142, 146], night: 0 },
    { top: [30, 48, 84], mid: [150, 82, 92], hor: [222, 138, 104], sandA: [134, 108, 88], sandB: [125, 100, 81], roadA: [60, 61, 74], roadB: [56, 57, 69], sil: [66, 54, 74], sea: [84, 82, 104], night: 0.55 },
    { top: [6, 11, 26], mid: [15, 30, 56], hor: [36, 60, 88], sandA: [44, 45, 54], sandB: [39, 40, 49], roadA: [34, 36, 46], roadB: [31, 33, 42], sil: [12, 20, 38], sea: [20, 38, 60], night: 1 },
  ];
  const rgb = (a, al) => (al == null ? `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})` : `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${al})`);
  const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

  function skyAt(t) { // t: 0..2
    const i = Math.min(1, Math.floor(t)), f = t - i, a = SKIES[i], b = SKIES[i + 1], o = {};
    for (const k in a) o[k] = Array.isArray(a[k]) ? mix(a[k], b[k], f) : lerp(a[k], b[k], f);
    return o;
  }

  /* The skyline is prepared as two masks: buildings and lit windows */
  const PANO_W = 2400, PANO_H = 300;
  let pano = null;
  function makePano() {
    const mk = () => { const c = document.createElement('canvas'); c.width = PANO_W; c.height = PANO_H; return c; };
    const sil = mk(), lit = mk(), c = sil.getContext('2d'), l = lit.getContext('2d');
    const r = root.Race.rng(77);
    c.fillStyle = '#fff';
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
    pano = { sil, lit, tint: mk(), key: '' };
  }

  function create(canvas) {
    const ctx = canvas.getContext('2d', { alpha: false });
    let W = 0, H = 0, FX = 0, FY = 0;
    let bgX = 0, sparks = [], shake = 0, stars = null;
    const pts = Array.from({ length: DRAW + 1 }, () => ({ x: 0, y: 0, w: 0, s: 0, clip: 0 }));
    makePano();

    function resize() {
      const cw = canvas.clientWidth || innerWidth, ch = canvas.clientHeight || innerHeight;
      const k = Math.min(devicePixelRatio || 1, 1600 / Math.max(cw, ch), 2);
      W = canvas.width = Math.max(2, Math.round(cw * k)); H = canvas.height = Math.max(2, Math.round(ch * k));
      FX = W > H ? W * 0.5 : Math.min(W * 0.95, H * 0.5); FY = H * 0.5;
      const r = root.Race.rng(5); stars = Array.from({ length: 130 }, () => [r() * W, r() * H * 0.42, r() * 1.4 + 0.5, r()]);
    }

    function background(sky, camY, slope) {
      const hy = Math.round(H * 0.5 + clamp(slope, -0.1, 0.1) * H);
      const g = ctx.createLinearGradient(0, 0, 0, hy);
      g.addColorStop(0, rgb(sky.top)); g.addColorStop(0.68, rgb(sky.mid)); g.addColorStop(1, rgb(sky.hor));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, hy + 1);
      const n = sky.night;
      if (n > 0.4) { ctx.fillStyle = '#fff'; for (const [x, y, s, a] of stars) { ctx.globalAlpha = (n - 0.4) * 1.4 * (0.3 + a * 0.6); ctx.fillRect(x, y, s, s); } ctx.globalAlpha = 1; }

      const scale = H / 900 * 1.15, pw = PANO_W * scale, ph = PANO_H * scale;
      const off = mod(bgX * pw, pw);
      // the sun moves with the panorama
      const sx = mod(1900 * scale - off + pw * 0.25, pw) - pw * 0.25;
      if (n < 0.75) {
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
      const sky = skyAt(clamp(t, 0, 2)), n = sky.night;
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
      background(sky, camY, slope * 0.55);

      const baseI = Math.floor(camZ / SEG), basePct = mod(camZ, SEG) / SEG;
      const camX = p.x * ROAD * 0.92;
      const fogC = mix(sky.hor, sky.sandA, 0.45);
      let x = 0, dx = -(segs[mod(baseI, N)].curve * basePct), maxY = H + 2;
      const cam = (o, wy, i, xo) => {
        const z = i * SEG - basePct * SEG; const s = DEPTH / Math.max(1, z);
        o.s = s; o.x = W / 2 + s * (xo - camX) * FX; o.y = Math.round(FY - s * (wy - camY) * FY); o.w = s * ROAD * FX;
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
        quad(a.x, y1, a.w * 1.1, b.x, b.y, b.w * 1.1, band ? rgb([200 * dim, 28 * dim, 46 * dim]) : rgb([240 * dim, 234 * dim, 220 * dim]));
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
        const fog = clamp((i / DRAW - 0.35) / 0.65, 0, 1) ** 1.6;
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
        const alpha = clamp((DRAW - i) / 40, 0, 1);
        for (const o of sg.props) {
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
            const img = S.car(c.kind === 'traffic' ? c.body : 'sport', c.color, lean, n);
            clipped(img, cx - w / 2, cy - h * 0.95, w, h, a.clip, alpha);
            if (n > 0.3 && cy < a.clip + 2) tail(cx, cy - h * 0.38, w, (n - 0.3) * 0.8);
            if (c.kind !== 'traffic' && w > W * 0.045 && w < W * 0.3) label(c.name, cx, cy - h * 1.05, w, c.kind === 'remote');
          }
        }
        if (i === playerSeg) drawPlayer(p, n, dt, pct, sg, race);
      }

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
    function label(name, x, y, w, human) {
      const fs = clamp(w * 0.16, 11, 24);
      ctx.font = `600 ${fs}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center';
      const tw = ctx.measureText(name).width + fs;
      ctx.fillStyle = human ? '#f4efe4' : 'rgba(16,18,26,.72)'; ctx.fillRect(x - tw / 2, y - fs * 1.15, tw, fs * 1.3);
      ctx.fillStyle = human ? '#14161f' : '#f4efe4'; ctx.fillText(name, x, y - fs * 0.15);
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
      const img = S.car('sport', p.color, p.speed > 300 ? p.steer : 0, n * 0.8);
      ctx.save(); ctx.translate(x, y); ctx.rotate(p.steer * pct * 0.018);
      ctx.drawImage(img, -w / 2, -h * 0.93, w, h);
      if (p.braking || n > 0.3) tail(0, -h * 0.36, w, p.braking ? 0.95 : (n - 0.3) * 0.6);
      if (p.boosting) {
        ctx.globalCompositeOperation = 'lighter';
        for (const e of [-0.255, 0.255]) { const f = 0.8 + Math.random() * 0.4; S.glow(ctx, w * e, -h * 0.13, w * 0.15 * f, '90,190,255', 0.95); S.glow(ctx, w * e, -h * 0.13, w * 0.06 * f, '255,255,255', 1); }
      }
      ctx.restore();
      // dust and sparks
      if (Math.abs(p.x) > 1 && p.speed > 1200) for (let k = 0; k < 2; k++) sparks.push({ x: x + (Math.random() - 0.5) * w, y: y - 4, vx: (Math.random() - 0.5) * w, vy: -h * (0.4 + Math.random()), r: w * (0.05 + Math.random() * 0.07), life: 0.6, dust: true });
      const next = [];
      for (const q of sparks) {
        q.life -= dt; if (q.life <= 0) continue;
        q.x += q.vx * dt; q.y += q.vy * dt; if (!q.dust) q.vy += H * 2.2 * dt; next.push(q);
        if (q.dust) { ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (1.8 - q.life), 0, 7); ctx.fillStyle = `rgba(190,160,120,${q.life * 0.5 * (1 - n * 0.6)})`; ctx.fill(); }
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
