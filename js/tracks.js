/* Track definitions: shape, roadside objects and basic properties. No DOM, so it also runs in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Tracks = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SEG = 200; // length of one road segment

  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (a, b, t) => lerp(a, b, 0.5 - Math.cos(t * Math.PI) / 2);

  /* Small seeded random generator, so every browser gets the same sequence */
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

  /* Each section: [enter, hold, leave, curve, end height, zone] */
  const TRACKS = {
    // Boulevard → city → oil field → hills → boulevard
    coast: {
      width: 1, wall: null, traffic: 16, seed: 1918,
      sections: [
        [60, 130, 60, 0, 0, 'boulevard'], [50, 90, 50, 2.2, 0, 'boulevard'], [50, 70, 50, -3, 900, 'boulevard'],
        [40, 60, 40, 0, 200, 'city'], [40, 60, 40, 4.4, 600, 'city'], [40, 50, 40, -4.4, 1600, 'city'], [60, 80, 60, 0, 2600, 'city'],
        [50, 90, 50, 2.6, 800, 'oilfield'], [40, 60, 40, 0, 1800, 'oilfield'], [40, 60, 40, 0, 500, 'oilfield'], [50, 110, 50, -3.6, 1500, 'oilfield'],
        [50, 60, 50, 5, 3200, 'hills'], [40, 40, 40, -5, 4200, 'hills'], [40, 50, 40, 3.4, 2400, 'hills'], [60, 90, 60, 0, 900, 'hills'],
        [50, 100, 50, -2.4, 0, 'boulevard'], [50, 100, 50, 0, 0, 'boulevard'],
      ],
    },
    // Village → serpentine climb → pass → descent
    mountain: {
      width: 0.95, wall: null, traffic: 11, seed: 4243,
      sections: [
        [50, 110, 50, 0, 0, 'village'], [40, 60, 40, -2.4, 800, 'village'],
        [40, 70, 40, 4.6, 2600, 'forest'], [40, 60, 40, -5, 4800, 'forest'], [40, 60, 40, 5.2, 7000, 'forest'], [40, 50, 40, -4.2, 8600, 'forest'],
        [50, 90, 50, 0, 10400, 'pass'], [40, 60, 40, 3, 9400, 'pass'], [40, 50, 40, 0, 11000, 'pass'], [50, 80, 50, -3.4, 10200, 'pass'],
        [60, 70, 60, 0, 7600, 'forest'], [40, 60, 40, 5, 6000, 'forest'], [40, 60, 40, -5.2, 4200, 'forest'], [40, 50, 40, 4, 2800, 'forest'],
        [60, 80, 60, 0, 1000, 'forest'], [50, 90, 50, -2.6, 0, 'village'], [50, 100, 50, 0, 0, 'village'],
      ],
    },
    // Old town streets between stone walls
    oldcity: {
      width: 0.8, wall: 1.2, traffic: 9, seed: 1141,
      sections: [
        [40, 100, 40, 0, 0, 'square'], [30, 40, 30, 4.4, 200, 'street'], [30, 40, 30, -5.4, 700, 'street'], [30, 50, 30, 0, 1300, 'street'],
        [30, 40, 30, 5.6, 1700, 'street'], [30, 30, 30, -3.4, 1500, 'street'], [40, 70, 40, 0, 600, 'square'],
        [30, 50, 30, -5.6, 200, 'street'], [30, 40, 30, 5, 900, 'street'], [30, 40, 30, 0, 1700, 'street'], [30, 50, 30, 4.2, 2300, 'street'],
        [30, 40, 30, -5, 1600, 'street'], [40, 80, 40, 0, 400, 'square'], [30, 40, 30, 5.4, 700, 'street'], [30, 50, 30, -4.6, 300, 'street'],
        [30, 50, 30, 2.6, 0, 'street'], [40, 110, 40, 0, 0, 'square'],
      ],
    },
  };

  /* Places roadside objects; r is the track's own random generator */
  const DECORATE = {
    coast(s, i, r, put, side) {
      if ((s.zone === 'boulevard' || s.zone === 'city') && i % 24 === 0) { put('lamp', -1.28); put('lampR', 1.28); }
      if (s.zone === 'boulevard') {
        if (i % 12 === 5) { put('palm', -1.6); put('palm', 1.6); }
        if (r() < 0.05) put('bush', side * (2 + r() * 2));
      } else if (s.zone === 'city') {
        if (i % 14 === 3) { put(r() < 0.5 ? 'block' : 'block2', -3.1 - r()); put(r() < 0.5 ? 'block' : 'block2', 3.1 + r()); }
        if (i % 16 === 9) put('cypress', side * 1.65);
      } else if (s.zone === 'oilfield') {
        if (i % 26 === 7) put('pump', side * (2.4 + r() * 1.6));
        if (r() < 0.12) put(r() < 0.5 ? 'rock' : 'bush', side * (1.5 + r() * 4));
      } else if (r() < 0.16) put(r() < 0.65 ? 'cypress' : 'rock', side * (1.6 + r() * 4));
      if (i % 210 === 100) put(['adSea', 'adTea', 'adRoad'][Math.floor(i / 210) % 3], side * 1.95);
    },
    mountain(s, i, r, put, side) {
      if (i % 16 === 0) { put('pole', -1.2); put('pole', 1.2); }
      if (s.zone === 'village') {
        if (i % 30 === 11) put('chalet', side * (2.7 + r()));
        if (r() < 0.1) put('fir', side * (1.7 + r() * 3));
        if (i % 24 === 12) put('lamp', -1.32);
      } else if (s.zone === 'forest') {
        if (r() < 0.42) put('fir', side * (1.6 + r() * 4.5));
        if (r() < 0.05) put('snowRock', side * (1.6 + r() * 3));
      } else {
        if (r() < 0.1) put('snowRock', side * (1.6 + r() * 4));
        if (i % 60 === 20) put('pylon', 3.2);
      }
      if (i % 260 === 130) put(['adTea', 'adRoad'][Math.floor(i / 260) % 2], side * 1.95);
    },
    oldcity(s, i, r, put, side) {
      if (i % 20 === 0) { put('lantern', -1.36); put('lantern', 1.36); }
      if (s.zone === 'street') {
        if (i % 13 === 4) { put(r() < 0.5 ? 'house' : 'house2', -2.15 - r() * 0.2); put(r() < 0.5 ? 'house' : 'house2', 2.15 + r() * 0.2); }
        if (i % 90 === 45) put('arch', 0);
      } else {
        if (i % 15 === 7) { put('palm', -1.75); put('cypress', 1.75); }
        if (i % 110 === 60) put('tower', side * 3.4);
        if (i % 75 === 30) put('adTea', side * 2.05);
      }
    },
  };

  const cache = {};
  function build(id) {
    if (!TRACKS[id]) id = 'coast';
    if (cache[id]) return cache[id];
    const def = TRACKS[id], segs = [];
    for (const [enter, hold, leave, curve, toY, zone] of def.sections) {
      const y0 = segs.length ? segs[segs.length - 1].y2 : 0;
      const n = enter + hold + leave;
      for (let i = 0; i < n; i++) {
        const c = i < enter ? curve * (i / enter) ** 2 : i < enter + hold ? curve : easeInOut(curve, 0, (i - enter - hold) / leave);
        segs.push({ i: segs.length, curve: c, zone, props: [], y1: easeInOut(y0, toY, i / n), y2: easeInOut(y0, toY, (i + 1) / n) });
      }
    }
    const r = rng(def.seed);
    for (let i = 6; i < segs.length; i++) {
      const s = segs[i], put = (type, x) => s.props.push({ type, x });
      if (Math.abs(s.curve) > 3 && i % 10 === 0) put(s.curve > 0 ? 'chevR' : 'chevL', s.curve > 0 ? -1.38 : 1.38);
      DECORATE[id](s, i, r, put, r() < 0.5 ? -1 : 1);
    }
    return (cache[id] = { id, segs, length: segs.length * SEG, width: def.width, wall: def.wall, traffic: def.traffic });
  }

  return { SEG, IDS: Object.keys(TRACKS), build, rng };
});
