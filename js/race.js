/* Race logic: track, physics, rivals. Independent of the DOM so it can be tested in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Race = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SEG = 200;            // length of one road segment
  const LAPS = 3;
  const MAX_SPEED = 12000;    // units per second
  const KMH = 240 / MAX_SPEED;
  const CAR_W = 0.3;          // relative to half the road width
  const CAR_LEN = 420;
  const LANES = [-0.62, 0, 0.62];
  const PROP_HIT = 0.24;

  const DIFFICULTY = {
    easy:   { top: 0.84, spread: 0.07 },
    normal: { top: 0.90, spread: 0.07 },
    hard:   { top: 0.96, spread: 0.06 },
  };

  const RIVALS = [
    { name: 'Tural',  color: '#f2b632' },
    { name: 'Aysel',  color: '#2f8f83' },
    { name: 'Rəşad',  color: '#e9e4d8' },
    { name: 'Nigar',  color: '#3566b8' },
    { name: 'Elvin',  color: '#e0702c' },
    { name: 'Günay',  color: '#7d3f7a' },
    { name: 'Kamran', color: '#4b5563' },
  ];

  // Colours for human players; index 0 is also the single-player car
  const PLAYER_COLORS = ['#c8102e', ...RIVALS.map(r => r.color)];

  const mod = (a, n) => ((a % n) + n) % n;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (a, b, t) => lerp(a, b, 0.5 - Math.cos(t * Math.PI) / 2);

  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- Track ---------- */
  function buildTrack() {
    const segs = [];
    const lastY = () => (segs.length ? segs[segs.length - 1].y2 : 0);

    function add(enter, hold, leave, curve, toY, zone) {
      const y0 = lastY();
      const n = enter + hold + leave;
      for (let i = 0; i < n; i++) {
        const c = i < enter ? curve * (i / enter) ** 2
          : i < enter + hold ? curve
          : easeInOut(curve, 0, (i - enter - hold) / leave);
        segs.push({
          i: segs.length, curve: c, zone, props: [],
          y1: easeInOut(y0, toY, i / n),
          y2: easeInOut(y0, toY, (i + 1) / n),
        });
      }
    }

    // Boulevard → city → oil field → hills → boulevard
    add(60, 130, 60, 0, 0, 'boulevard');
    add(50, 90, 50, 2.2, 0, 'boulevard');
    add(50, 70, 50, -3, 900, 'boulevard');
    add(40, 60, 40, 0, 200, 'city');
    add(40, 60, 40, 4.4, 600, 'city');
    add(40, 50, 40, -4.4, 1600, 'city');
    add(60, 80, 60, 0, 2600, 'city');
    add(50, 90, 50, 2.6, 800, 'oilfield');
    add(40, 60, 40, 0, 1800, 'oilfield');
    add(40, 60, 40, 0, 500, 'oilfield');
    add(50, 110, 50, -3.6, 1500, 'oilfield');
    add(50, 60, 50, 5, 3200, 'hills');
    add(40, 40, 40, -5, 4200, 'hills');
    add(40, 50, 40, 3.4, 2400, 'hills');
    add(60, 90, 60, 0, 900, 'hills');
    add(50, 100, 50, -2.4, 0, 'boulevard');
    add(50, 100, 50, 0, 0, 'boulevard');

    decorate(segs);
    return { segs, length: segs.length * SEG };
  }

  function decorate(segs) {
    const r = rng(1918);
    const put = (i, type, x) => { if (segs[i]) segs[i].props.push({ type, x }); };
    for (let i = 6; i < segs.length; i++) {
      const s = segs[i];
      if (s.zone !== 'hills' && s.zone !== 'oilfield' && i % 24 === 0) {
        put(i, 'lamp', -1.28); put(i, 'lampR', 1.28);
      }
      if (Math.abs(s.curve) > 3 && i % 10 === 0) {
        put(i, s.curve > 0 ? 'chevR' : 'chevL', s.curve > 0 ? -1.35 : 1.35);
      }
      const side = r() < 0.5 ? -1 : 1;
      if (s.zone === 'boulevard') {
        if (i % 12 === 5) { put(i, 'palm', -1.6); put(i, 'palm', 1.6); }
        if (r() < 0.05) put(i, 'bush', side * (2 + r() * 2));
      } else if (s.zone === 'city') {
        if (i % 14 === 3) { put(i, r() < 0.5 ? 'block' : 'block2', -3.1 - r()); put(i, r() < 0.5 ? 'block' : 'block2', 3.1 + r()); }
        if (i % 16 === 9) put(i, 'cypress', side * 1.65);
      } else if (s.zone === 'oilfield') {
        if (i % 26 === 7) put(i, 'pump', side * (2.4 + r() * 1.6));
        if (r() < 0.12) put(i, r() < 0.5 ? 'rock' : 'bush', side * (1.5 + r() * 4));
      } else {
        if (r() < 0.16) put(i, r() < 0.65 ? 'cypress' : 'rock', side * (1.6 + r() * 4));
      }
      if (i % 210 === 100) put(i, ['adSea', 'adTea', 'adRoad'][Math.floor(i / 210) % 3], side * 1.95);
    }
  }

  /* ---------- Race ----------
   * Single player: everything is simulated here.
   * Online (opts.net = { humans: [{ id, name, color, me }], driver }): each browser simulates its own car,
   * the driver also simulates the computer rivals, and everyone else's cars follow network updates.
   * Traffic is a pure function of the seed and the race clock, so it needs no messages.
   */
  function createRace(opts = {}) {
    const track = opts.track || buildTrack();
    const level = DIFFICULTY[opts.difficulty] || DIFFICULTY.normal;
    const rand = rng(opts.seed == null ? Date.now() : opts.seed);
    const L = track.length;
    const segAt = z => track.segs[Math.floor(mod(z, L) / SEG) % track.segs.length];

    const player = { isPlayer: true, color: '#c8102e', z: -8 * 480, x: 0.4, speed: 0, nitro: 0.5, boosting: false, draft: false, steer: 0, lapTimes: [], lapStart: 0, finish: null };

    const net = opts.net || null;
    const cars = [];
    const humans = net ? net.humans : [];
    const bots = net ? RIVALS.filter(d => !humans.some(h => PLAYER_COLORS[h.color] === d.color)).slice(0, RIVALS.length + 1 - humans.length) : RIVALS;
    bots.forEach((d, i) => {
      const skill = 1 - (i / (RIVALS.length - 1)) * level.spread * 2;
      cars.push({
        kind: 'rival', name: d.name, color: d.color,
        z: -(i + 1) * 480, x: i % 2 ? 0.4 : -0.4, tx: i % 2 ? 0.4 : -0.4,
        speed: 0, top: MAX_SPEED * (level.top + level.spread) * skill,
        acc: 4300 + rand() * 500, wobble: rand() * 6, finish: null,
      });
    });
    if (net) {
      // Humans line up behind the computer rivals in an order drawn from the shared seed
      const order = humans.map(h => ({ h, key: rand() })).sort((a, b) => a.key - b.key).map(o => o.h);
      order.forEach((h, i) => {
        const slot = bots.length + i;
        const at = { id: h.id, name: h.name, color: PLAYER_COLORS[h.color], z: -(slot + 1) * 480, x: slot % 2 ? 0.4 : -0.4 };
        if (h.me) Object.assign(player, at);
        else cars.push({ kind: 'remote', ...at, tx: at.x, speed: 0, top: MAX_SPEED * 0.9, finish: null });
      });
    }
    const N = 16;
    for (let i = 0; i < N; i++) {
      const lane = LANES[Math.floor(rand() * 3)];
      cars.push({
        kind: 'traffic', body: ['taxi', 'van', 'sedan'][i % 3],
        color: ['#6a4c93', '#d9d5ca', '#8a9a5b', '#a9b4c2'][i % 4],
        z: 16000 + (i / N) * (L - 22000) + rand() * 3000,
        x: lane, tx: lane, speed: 4600 + rand() * 1700, top: 0,
      });
      const c = cars[cars.length - 1];
      if (net) c.speed = 4700 + LANES.indexOf(lane) * 500; // one speed per lane, so traffic never meets itself
      c.top = c.speed; c.z0 = c.z;
    }

    const race = { track, L, player, cars, time: 0, countdown: opts.countdown == null ? 3.6 : opts.countdown, state: 'countdown', events: [], segAt, step, standings, position, lap, net, level: DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal', clock, receive, removeCar };
    const simulated = c => !net || (c.kind === 'rival' && net.driver);

    function lap(z = player.z) { return clamp(Math.floor(z / L) + 1, 1, LAPS); }
    function rank(c) { return c.finish != null ? 1e12 - c.finish : c.z; }
    function standings() {
      return [player, ...cars.filter(c => c.kind !== 'traffic')].sort((a, b) => rank(b) - rank(a));
    }
    function position() { return standings().indexOf(player) + 1; }

    /* Seconds since "go"; negative during the countdown */
    function clock() { return race.state === 'countdown' ? -race.countdown : race.time; }

    /* Network update for one car, measured at race time `at` */
    function receive(car, at, z, x, speed, steer) { car.net = { at, z, x, speed, steer }; }
    function removeCar(car) { const i = cars.indexOf(car); if (i >= 0) cars.splice(i, 1); }

    /* Dead reckoning: predict where the car is now and glide towards that point */
    function followNetwork(c, dt) {
      const n = c.net;
      if (!n) return;
      const age = clamp(race.time - n.at, 0, 1);
      const z = n.z + n.speed * age, gap = z - c.z;
      c.speed = n.speed;
      c.z = Math.abs(gap) > 3000 ? z : c.z + n.speed * dt * (race.time - n.at < 1 ? 1 : 0) + gap * Math.min(1, dt * 5);
      c.x += (n.x - c.x) * Math.min(1, dt * 8);
      c.tx = c.x; c.lean = n.steer;
    }

    const ahead = (from, to) => mod(to - from, L);
    const overlap = (a, b, pad = 1) => Math.abs(a - b) < CAR_W * pad;

    function step(dt, input) {
      race.events.length = 0;
      if (race.state === 'countdown') {
        const before = Math.ceil(race.countdown);
        race.countdown -= dt;
        const now = Math.ceil(race.countdown);
        if (now !== before && now > 0) race.events.push('beep');
        if (race.countdown <= 0) { race.state = 'racing'; race.events.push('go'); }
        return;
      }
      race.time += dt;
      stepPlayer(dt, race.state === 'finished' ? autopilot() : input);
      stepCars(dt);
      collide();
      progress();
    }

    function autopilot() {
      return { throttle: player.speed < MAX_SPEED * 0.45, brake: false, nitro: false, steer: clamp(-player.x * 2 + segAt(player.z).curve * 0.06, -1, 1) };
    }

    function stepPlayer(dt, input) {
      const p = player;
      const seg = segAt(p.z);
      const pct = p.speed / MAX_SPEED;
      p.steer = input.steer || 0;

      // Slipstream: nitro refills faster right behind another car
      p.draft = p.speed > MAX_SPEED * 0.5 && cars.some(c => {
        const g = ahead(p.z, c.z);
        return g > CAR_LEN && g < 2600 && overlap(p.x, c.x, 0.9);
      });
      p.boosting = !!input.nitro && p.nitro > 0 && p.speed > MAX_SPEED * 0.2 && !(p.dry && p.nitro < 0.15);
      p.dry = !!input.nitro && (p.nitro <= 0 || (p.dry && p.nitro < 0.15));
      p.nitro = clamp(p.nitro + dt * (p.boosting ? -0.34 : p.draft ? 0.3 : 0.045), 0, 1);

      const top = MAX_SPEED * (p.boosting ? 1.22 : 1);
      const off = Math.abs(p.x) > 1;
      if (input.brake) p.speed -= 9500 * dt;
      else if (input.throttle || p.boosting) {
        if (p.speed < top) p.speed = Math.min(top, p.speed + (p.boosting ? 7000 : 5200 * (1 - 0.62 * pct)) * dt);
        else p.speed -= 2600 * dt;
      } else p.speed -= 2400 * dt;
      if (off && p.speed > MAX_SPEED * 0.32) p.speed -= 9000 * dt;
      p.speed = Math.max(0, p.speed);

      const grip = dt * 2 * Math.min(1, pct * 1.6);
      p.x += p.steer * grip;
      p.x -= dt * 2 * pct * pct * seg.curve * 0.2;
      p.x = clamp(p.x, -2.2, 2.2);

      const from = Math.floor(p.z / SEG);
      p.z += p.speed * dt;
      const to = Math.floor(p.z / SEG);
      if (off) {
        for (let i = from + 1; i <= to; i++) {
          const s = track.segs[mod(i, track.segs.length)];
          const hit = s.props.find(o => Math.abs(o.x - p.x) < PROP_HIT);
          if (hit && p.speed > 1500) {
            p.speed *= 0.2; p.z = i * SEG - 1;
            p.x -= Math.sign(hit.x) * 0.25;
            race.events.push('crash');
            break;
          }
        }
      }
    }

    function stepCars(dt) {
      const everyone = [...cars, player];
      const pack = [player, ...cars.filter(c => c.kind === 'remote')];
      const packZ = pack.reduce((sum, c) => sum + c.z, 0) / pack.length;
      for (const c of cars) {
        if (net && c.kind === 'traffic') { c.z = c.z0 + c.speed * race.time; continue; }
        if (!simulated(c)) { followNetwork(c, dt); continue; }
        let target = c.top;
        if (c.kind === 'rival') {
          const curve = Math.abs(segAt(c.z).curve);
          target *= 1 - curve * 0.014;
          // Mild rubber-banding keeps the gaps from growing too large
          if (c.finish == null && player.finish == null) target *= 1 + clamp((packZ - c.z) / 60000, -0.06, 0.05);
          if (c.finish != null) target = MAX_SPEED * 0.45;
        }
        const look = c.kind === 'rival' ? 5200 : 1400;
        let block = null, gap = look;
        for (const o of everyone) {
          if (o === c) continue;
          const g = ahead(c.z, o.z);
          if (g < gap && overlap(c.x, o.x, 1.15) && o.speed < c.speed + 200) { gap = g; block = o; }
        }
        if (block) {
          if (c.kind === 'rival') c.tx = freeLane(c, block, everyone);
          if (gap < 900) target = Math.min(target, block.speed * 0.97);
        } else if (c.kind === 'rival' && Math.abs(c.tx) > 0.7) c.tx *= 0.8;

        if (c.speed < target) c.speed = Math.min(target, c.speed + (c.acc || 3000) * (1 - 0.55 * c.speed / MAX_SPEED) * dt);
        else c.speed = Math.max(target, c.speed - 7500 * dt);
        const rate = c.kind === 'rival' ? 1.1 : 0.4;
        const dx = clamp(c.tx - c.x, -rate * dt, rate * dt) * Math.min(1, c.speed / 3000);
        const nx = c.x + dx;
        // Never steer into a car that is alongside
        const sideBlocked = everyone.some(o => {
          if (o === c || Math.abs(o.x - nx) >= CAR_W * 1.05 || Math.abs(o.x - nx) >= Math.abs(o.x - c.x)) return false;
          const g = ahead(c.z, o.z);
          return g < CAR_LEN || g > L - CAR_LEN;
        });
        c.lean = sideBlocked ? 0 : clamp(dx / dt, -1, 1);
        if (!sideBlocked) c.x = nx;
        c.z += c.speed * dt;
      }
    }

    function freeLane(c, block, everyone) {
      let best = c.tx, score = -Infinity;
      for (const x of [-0.75, -0.38, 0, 0.38, 0.75]) {
        let clear = 6000;
        for (const o of everyone) {
          if (o === c || !overlap(x, o.x, 1.2)) continue;
          const g = ahead(c.z, o.z);
          if (g < clear) clear = g;
          if (g > L - CAR_LEN) clear = 0;
        }
        const s = clear - Math.abs(x - c.x) * 1500;
        if (s > score) { score = s; best = x; }
      }
      return best;
    }

    function collide() {
      const p = player;
      for (const c of cars) {
        if (!overlap(p.x, c.x, 0.92)) continue;
        const g = ahead(p.z, c.z);
        if (c.kind === 'remote') {
          // Another person's car: a light touch that slows the car behind, never a crash
          if (g < CAR_LEN && p.speed > c.speed) {
            p.speed = c.speed * 0.97;
            p.z = Math.max(p.z - 60, nearest(p.z, c.z) - CAR_LEN);
            if (p.speed > 1000) race.events.push('bump');
          }
        } else if (g < CAR_LEN && p.speed > c.speed) {
          const hard = p.speed - c.speed > 1500;
          p.speed = c.speed * (hard ? 0.7 : 0.94);
          // c may be on another lap: keep the player on their own lap
          p.z = nearest(p.z, c.z) - CAR_LEN;
          race.events.push(hard ? 'crash' : 'bump');
        } else if (g > L - CAR_LEN && c.speed > p.speed && simulated(c)) {
          c.speed = p.speed * 0.9;
          if (race.state === 'racing' && p.speed > 1000) race.events.push('bump');
        }
      }
    }
    function nearest(ref, z) { return z + Math.round((ref - z) / L) * L; }

    function progress() {
      const p = player;
      if (p.finish == null) {
        const done = Math.floor(p.z / L);
        if (done > p.lapTimes.length) {
          p.lapTimes.push(race.time - p.lapStart);
          p.lapStart = race.time;
          race.events.push('lap');
          if (p.lapTimes.length >= LAPS) { p.finish = race.time; race.state = 'finished'; race.events.push('finish'); }
        }
      }
      for (const c of cars) {
        if (c.kind === 'rival' && simulated(c) && c.finish == null && c.z >= LAPS * L) c.finish = race.time;
      }
    }

    /* Final table: times are estimated for cars still on the track */
    race.results = () => standings().map((c, i) => ({
      place: i + 1, name: c.name, color: c.color, isPlayer: !!c.isPlayer, isHuman: c.kind === 'remote',
      time: c.finish != null ? c.finish : race.time + (LAPS * L - c.z) / (c.top * 0.95), estimated: c.finish == null,
    })).sort((a, b) => a.time - b.time).map((r, i) => ({ ...r, place: i + 1 }));

    return race;
  }

  function formatTime(t) {
    const cs = Math.max(0, Math.round(t * 100));
    const m = Math.floor(cs / 6000), s = Math.floor(cs / 100) % 60, c = cs % 100;
    return `${m}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
  }

  return { FIELD: RIVALS.length + 1, PLAYER_COLORS, SEG, LAPS, MAX_SPEED, KMH, CAR_W, CAR_LEN, buildTrack, createRace, formatTime, mod, clamp, lerp, rng };
});
