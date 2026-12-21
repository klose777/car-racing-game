/* Coins, owned cars and upgrades, kept in this browser, and the garage screen. */
(function (root) {
  'use strict';
  const { t } = root.I18n, C = root.Cars;
  const $ = id => document.getElementById(id);
  const KEY = 'car-racing-game.garage';
  const state = { coins: 0, owned: ['sport'], body: 'sport', color: C.COLORS[0], up: {} };
  let app = null, shown = 'sport';

  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s) {
      state.coins = Math.max(0, Math.floor(s.coins) || 0);
      state.owned = ['sport', ...C.IDS.filter(id => id !== 'sport' && (s.owned || []).includes(id))];
      if (state.owned.includes(s.body)) state.body = s.body;
      if (C.COLORS.includes(s.color)) state.color = s.color;
      state.up = s.up || {};
    }
  } catch { /* storage unavailable or damaged: start fresh */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* this visit only */ } };

  /* The car on screen: in the garage this can be one that is not bought yet */
  function car() {
    const body = $('garage').hidden ? state.body : shown;
    return { body, color: state.color, stats: C.stats(body, state.up[body]) };
  }

  function earn(place, level) {
    const n = C.prize(place, level);
    state.coins += n; save(); paintCoins();
    return n;
  }

  function spend(n) {
    if (state.coins < n) { $('garageNote').textContent = t('needCoins', { n: n - state.coins }); return false; }
    state.coins -= n; return true;
  }

  function init(api) {
    app = api;
    $('openGarage').onclick = () => { shown = state.body; app.show('garage'); paint(); };
    $('garageBack').onclick = () => { app.show('menu'); app.changed(); };
    $('buyCar').onclick = () => { if (spend(C.CARS[shown].price)) { state.owned.push(shown); state.body = shown; update(); } };
    root.I18n.onChange(() => { paintCoins(); });
    paintCoins();
  }
  function update() { save(); paint(); }

  const paintCoins = () => { for (const el of document.querySelectorAll('.coins')) el.textContent = t('coins', { n: state.coins }); };

  function paint() {
    const owned = state.owned.includes(shown), up = state.up[shown] || {}, stats = C.stats(shown, up);
    paintCoins();
    $('garageNote').textContent = owned ? t('onlineNote') : '';
    $('carList').replaceChildren(...C.IDS.map(id => {
      const b = document.createElement('button'), note = document.createElement('small');
      note.textContent = state.owned.includes(id) ? (id === state.body ? t('selectCar') : '\u00a0') : t('coins', { n: C.CARS[id].price });
      b.append(t('car_' + id), note); b.setAttribute('aria-pressed', String(id === shown));
      b.onclick = () => { shown = id; if (state.owned.includes(id)) state.body = id; update(); };
      return b;
    }));
    $('carStats').replaceChildren(...['top', 'acc', 'grip', 'nitro'].map(k => {
      const row = document.createElement('div'), bar = document.createElement('div'), fill = document.createElement('i');
      const [min, max] = { top: [0.93, 1.1], acc: [0.8, 1.3], grip: [0.7, 1.45], nitro: [0.7, 2] }[k];
      fill.style.width = `${Math.round((stats[k] - min) / (max - min) * 100)}%`;
      row.className = 'stat'; bar.append(fill); row.append(t('stat_' + k), bar);
      return row;
    }));
    $('carColors').replaceChildren(...C.COLORS.map(color => {
      const b = document.createElement('button');
      b.style.background = color; b.setAttribute('aria-label', `${t('colour')} ${C.COLORS.indexOf(color) + 1}`); b.setAttribute('aria-pressed', String(color === state.color));
      b.onclick = () => { state.color = color; update(); };
      return b;
    }));
    $('carUpgrades').replaceChildren(...C.UPGRADES.map(k => {
      const n = up[k] || 0, price = C.UPGRADE_PRICES[n], b = document.createElement('button'), note = document.createElement('small');
      note.textContent = `${'●'.repeat(n)}${'○'.repeat(3 - n)} ${price ? t('buy', { n: price }) : t('maxed')}`;
      b.append(t('up_' + k), note); b.disabled = !owned || !price;
      b.onclick = () => { if (spend(price)) { state.up[shown] = { ...up, [k]: n + 1 }; update(); } };
      return b;
    }));
    $('buyCar').hidden = owned;
    $('buyCar').textContent = t('buyCar', { n: C.CARS[shown].price });
    app.changed();
  }

  root.Garage = { init, car, earn };
})(window);
