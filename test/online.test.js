'use strict';
const test = require('node:test');
const assert = require('node:assert');
const R = require('../js/race.js');

const humans = [{ id: 1, name: 'A', color: 0 }, { id: 2, name: 'B', color: 3 }, { id: 3, name: 'C', color: 1 }];
const make = me => R.createRace({ seed: 42, difficulty: 'normal', countdown: 0.5, net: { driver: me === 1, humans: humans.map(h => ({ ...h, me: h.id === me })) } });
const gap = (a, b) => Math.abs(a - b);

test('every browser builds the same grid and traffic', () => {
  const [a, b] = [make(1), make(2)];
  assert.equal(a.standings().length, 8);
  assert.deepEqual(a.standings().map(c => [c.name, c.color, c.z]), b.standings().map(c => [c.name, c.color, c.z]));
  assert.equal(new Set(a.standings().map(c => c.color)).size, 8);
  const traffic = r => r.cars.filter(c => c.kind === 'traffic').map(c => [c.x, c.z, c.speed]);
  assert.deepEqual(traffic(a), traffic(b));
});

test('positions agree between browsers with 120 ms latency', () => {
  const races = new Map(humans.map(h => [h.id, make(h.id)]));
  const queue = [];
  let worst = 0;
  for (let i = 0; i < 60 * 40; i++) {
    const now = i / 60;
    while (queue.length && queue[0].due <= now) queue.shift().run();
    for (const [id, race] of races) {
      const p = race.player, curve = race.segAt(p.z + 600).curve;
      race.step(1 / 60, { throttle: true, steer: R.clamp(-p.x * 3 + (id - 2) * 0.8 + curve * 0.2 * p.speed / R.MAX_SPEED, -1, 1) });
      if (i % 6 || race.state === 'countdown') continue;
      const at = race.time, s = [p.z, p.x, p.speed, p.steer];
      const bots = race.net.driver && race.cars.filter(c => c.kind === 'rival').map(c => [c.z, c.x, c.speed]);
      for (const [other, target] of races) if (other !== id) queue.push({ due: now + 0.12, run() {
        target.receive(target.cars.find(c => c.id === id), at, ...s);
        if (bots) target.cars.filter(c => c.kind === 'rival').forEach((c, k) => target.receive(c, at, ...bots[k], 0));
      } });
    }
    if (now > 8) for (const [id, race] of races) for (const c of race.cars) {
      if (c.kind === 'remote') worst = Math.max(worst, gap(c.z, races.get(c.id).player.z));
      if (c.kind === 'traffic') assert.ok(gap(c.z, races.get(1).cars.find(o => o.kind === 'traffic' && o.z0 === c.z0).z) < 1);
    }
  }
  assert.ok(worst < 2500, `largest position error ${worst}`);
  if (process.env.VERBOSE) console.log('largest position error', Math.round(worst), 'units; car length', R.CAR_LEN);
});

test('a car that leaves is removed from the table', () => {
  const race = make(1);
  race.removeCar(race.cars.find(c => c.id === 2));
  assert.equal(race.results().length, 7);
});
