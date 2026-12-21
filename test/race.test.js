'use strict';
const test = require('node:test');
const assert = require('node:assert');
const R = require('../js/race.js');
const Tracks = require('../js/tracks.js');
const Cars = require('../js/cars.js');

// Simple bot: keeps to the middle and avoids the car ahead
function bot(race) {
  const p = race.player;
  let want = 0;
  for (const x of [0, -0.6, 0.6]) {
    const busy = race.cars.some(c => { const g = R.mod(c.z - p.z, race.L); return g < 4500 && Math.abs(c.x - x) < 0.36 / race.track.width; });
    if (!busy) { want = x; break; }
  }
  const curve = race.segAt(p.z + 600).curve;
  const steer = R.clamp((want - p.x) * 4 + curve * 0.2 * (p.speed / R.MAX_SPEED), -1, 1);
  const pull = Math.abs(curve) * 0.2 * (p.speed / R.MAX_SPEED) ** 2;
  return { throttle: pull < 0.95, brake: false, nitro: p.nitro > 0.5 && pull < 0.5, steer };
}
function run(difficulty, seed, drive = bot, limit = 600, more = {}) {
  const race = R.createRace({ difficulty, seed, ...more });
  let crashes = 0;
  while (race.state !== 'finished' && race.time < limit) {
    race.step(1 / 60, drive(race));
    crashes += race.events.filter(e => e === 'crash').length;
    assert.ok(Number.isFinite(race.player.z) && Number.isFinite(race.player.x));
  }
  return { race, crashes };
}

for (const id of Tracks.IDS) {
  test(`track ${id} is closed and smooth`, () => {
    const { segs, length } = Tracks.build(id);
    assert.equal(length, segs.length * R.SEG);
    assert.ok(Math.abs(segs[0].y1 - segs[segs.length - 1].y2) < 1);
    for (let i = 1; i < segs.length; i++) assert.ok(Math.abs(segs[i].y1 - segs[i - 1].y2) < 1e-6);
  });

  for (const weather of R.WEATHER) {
    test(`a bot finishes ${id} in ${weather}`, () => {
      const { race, crashes } = run('normal', 7, bot, 600, { track: Tracks.build(id), weather });
      assert.equal(race.state, 'finished');
      if (process.env.VERBOSE) console.log(id, weather, R.formatTime(race.player.finish), 'place', race.position(), 'crashes', crashes, 'last', R.formatTime(race.results()[7].time));
    });
  }
}

test('better cars and upgrades are faster', () => {
  const time = stats => run('normal', 3, bot, 600, { car: { stats } }).race.player.finish;
  const base = time(Cars.stats('sport'));
  assert.ok(time(Cars.stats('sport', { engine: 3, tyres: 3, nitro: 3 })) < base);
  assert.ok(time(Cars.stats('hyper')) < base);
});

test('prizes fall with the place and rise with the level', () => {
  assert.ok(Cars.prize(1, 'normal') > Cars.prize(2, 'normal'));
  assert.ok(Cars.prize(1, 'hard') > Cars.prize(1, 'normal'));
});

for (const d of ['easy', 'normal', 'hard']) {
  test(`a bot finishes the race (${d})`, () => {
    const rows = [1, 2, 3, 4].map(seed => {
      const { race, crashes } = run(d, seed);
      assert.equal(race.state, 'finished');
      assert.equal(race.player.lapTimes.length, R.LAPS);
      const res = race.results();
      assert.equal(res.length, 8);
      assert.deepEqual(res.map(r => r.place), [1, 2, 3, 4, 5, 6, 7, 8]);
      for (let i = 1; i < 8; i++) assert.ok(res[i].time >= res[i - 1].time);
      return `${R.formatTime(race.player.finish)} place ${race.position()} crashes ${crashes} first ${R.formatTime(res[0].time)} last ${R.formatTime(res[7].time)}`;
    });
    if (process.env.VERBOSE) console.log(d, rows);
  });
}

test('without throttle the car stays put in last place', () => {
  const { race } = run('normal', 5, () => ({}), 40);
  assert.equal(race.player.speed, 0);
  assert.equal(race.position(), 8);
});

test('leaving the road slows the car', () => {
  const race = R.createRace({ seed: 1 });
  race.state = 'racing'; race.cars.length = 0;
  Object.assign(race.player, { z: 50 * R.SEG, x: 1.2, speed: R.MAX_SPEED });
  for (let i = 0; i < 60; i++) race.step(1 / 60, { throttle: true });
  assert.ok(race.player.speed < R.MAX_SPEED * 0.5);
});

test('time format', () => {
  assert.equal(R.formatTime(83.456), '1:23.46');
  assert.equal(R.formatTime(59.999), '1:00.00');
});
