/* Cars, upgrades and prices. Values are multipliers around the base car. No DOM. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Cars = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const CARS = {
    sport:   { price: 0,    top: 1,     acc: 1,    grip: 1,    nitro: 1 },
    classic: { price: 400,  top: 0.965, acc: 0.95, grip: 0.96, nitro: 1.5 },
    hatch:   { price: 700,  top: 0.98,  acc: 1.1,  grip: 1.2,  nitro: 1 },
    muscle:  { price: 1500, top: 1.03,  acc: 1.12, grip: 0.86, nitro: 1.1 },
    hyper:   { price: 4000, top: 1.055, acc: 1.08, grip: 1.1,  nitro: 1.15 },
  };
  const COLORS = ['#c8102e', '#f2b632', '#2f8f83', '#e9e4d8', '#3566b8', '#e0702c', '#7d3f7a', '#4b5563'];
  const UPGRADES = ['engine', 'tyres', 'nitro'];
  const UPGRADE_PRICES = [200, 450, 900];
  const PRIZES = [500, 350, 250, 180, 120, 80, 50, 30];
  const LEVEL_BONUS = { easy: 0.7, normal: 1, hard: 1.5 };

  function stats(id, up = {}) {
    const c = CARS[id] || CARS.sport, n = k => Math.min(3, up[k] || 0);
    return { top: c.top + n('engine') * 0.012, acc: c.acc + n('engine') * 0.05, grip: c.grip + n('tyres') * 0.07, nitro: c.nitro + n('nitro') * 0.15 };
  }
  const prize = (place, level) => Math.round((PRIZES[place - 1] || 0) * (LEVEL_BONUS[level] || 1) / 10) * 10;

  return { CARS, IDS: Object.keys(CARS), COLORS, UPGRADES, UPGRADE_PRICES, stats, prize };
});
