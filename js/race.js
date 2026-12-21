/* Race logic: physics, rivals, weather effects. Independent of the DOM so it can be tested in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./tracks.js'), require('./cars.js'));
  else root.Race = factory(root.Tracks, root.Cars);
})(typeof self !== 'undefined' ? self : this, function (Tracks, Cars) {
  'use strict';

  const { SEG, rng } = Tracks;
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

  /* steer: response of the wheel, slide: pull to the outside of a curve, brake: braking force */
  const WEATHER = {
    clear: { steer: 1, slide: 1, brake: 1 },
    rain:  { steer: 0.86, slide: 1.3, brake: 0.75 },
    fog:   { steer: 1, slide: 1.05, brake: 0.95 },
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

  /* ---------- Race ----------
   * Single player: everything is simulated here.
   * Online (opts.net = { humans: [{ id, name, color, me }], driver }): each browser simulates its own car,
   * the driver also simulates the computer rivals, and everyone else's cars follow network updates.
   * Traffic is a pure function of the seed and the race clock, so it needs no messages.
   */
  function createRace(opts = {}) {
    const track = opts.track || Tracks.build('coast');
    const weather = WEATHER[opts.weather] ? opts.weather : 'clear', air = WEATHER[weather];
    const carW = CAR_W / track.width; // on a narrow road the same car takes up more of the width
    const level = DIFFICULTY[opts.difficulty] || DIFFICULTY.normal;
    const rand = rng(opts.seed == null ? Date.now() : opts.seed);
    const L = track.length;
    const segAt = z => track.segs[Math.floor(mod(z, L) / SEG) % track.segs.length];

    const car = opts.car || {};
    const player = { isPlayer: true, color: car.color || '#c8102e', body: car.body || 'sport', stats: car.stats || Cars.stats('sport'), z: -8 * 480, x: 0.4, speed: 0, nitro: 0.5, boosting: false, draft: false, steer: 0, lapTimes: [], lapStart: 0, finish: null };

    const net = opts.net || null;
    const cars = [];
    const humans = net ? net.humans : [];
    const bots = net ? RIVALS.filter(d => !humans.some(h => PLAYER_COLORS[h.color] === d.color)).slice(0, RIVALS.length + 1 - humans.length) : RIVALS;
    bots.forEach((d, i) => {
      const skill = 1 - (i / (RIVALS.length - 1)) * level.spread * 2;
      cars.push({
        kind: 'rival', name: d.name, color: d.color, body: Cars.IDS[(i * 2 + 1) % Cars.IDS.length],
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
        const at = { id: h.id, name: h.name, color: PLAYER_COLORS[h.color], body: h.body || 'sport', z: -(slot + 1) * 480, x: slot % 2 ? 0.4 : -0.4 };
        if (h.me) Object.assign(player, at);
        else cars.push({ kind: 'remote', ...at, tx: at.x, speed: 0, top: MAX_SPEED * 0.9, finish: null });
      });
    }
    const N = track.traffic;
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

    const race = { track, weather, L, player, cars, time: 0, countdown: opts.countdown == null ? 3.6 : opts.countdown, state: 'countdown', events: [], segAt, step, standings, position, lap, net, level: DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal', clock, receive, removeCar };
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
    const overlap = (a, b, pad = 1) => Math.abs(a - b) < carW * pad;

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
      const p = player, st = p.stats;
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
      p.nitro = clamp(p.nitro + dt * (p.boosting ? -0.34 / st.nitro : (p.draft ? 0.3 : 0.045) * st.nitro), 0, 1);

      const top = MAX_SPEED * st.top * (p.boosting ? 1.22 : 1);
      const off = Math.abs(p.x) > 1;
      if (input.brake) p.speed -= 9500 * air.brake * dt;
      else if (input.throttle || p.boosting) {
        if (p.speed < top) p.speed = Math.min(top, p.speed + (p.boosting ? 7000 : 5200 * (1 - 0.62 * pct)) * st.acc * dt);
        else p.speed -= 2600 * dt;
      } else p.speed -= 2400 * dt;
      if (off && !track.wall && p.speed > MAX_SPEED * 0.32) p.speed -= 9000 * dt;
      p.speed = Math.max(0, p.speed);

      const grip = dt * 2 * Math.min(1, pct * 1.6) * air.steer * Math.sqrt(st.grip);
      p.x += p.steer * grip;
      p.x -= dt * 2 * pct * pct * seg.curve * 0.2 * air.slide / st.grip;
      const edge = track.wall || 2.2;
      if (track.wall && Math.abs(p.x) > edge) {
        // Scraping along a stone wall
        if (p.speed > MAX_SPEED * 0.35) p.speed -= 14000 * dt;
        if (p.speed > 2500) race.events.push('scrape');
      }
      p.x = clamp(p.x, -edge, edge);

      const from = Math.floor(p.z / SEG);
      p.z += p.speed * dt;
      const to = Math.floor(p.z / SEG);
      if (off && !track.wall) {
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
          target *= 1 - curve * 0.014 * air.slide;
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
          if (o === c || Math.abs(o.x - nx) >= carW * 1.05 || Math.abs(o.x - nx) >= Math.abs(o.x - c.x)) return false;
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

  return { FIELD: RIVALS.length + 1, PLAYER_COLORS, WEATHER: Object.keys(WEATHER), SEG, LAPS, MAX_SPEED, KMH, CAR_W, CAR_LEN, createRace, formatTime, mod, clamp, lerp, rng };
});
