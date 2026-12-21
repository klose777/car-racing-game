(function () {
  'use strict';
  const R = window.Race, { choice } = window.UI, I18n = window.I18n, t = I18n.t, $ = id => document.getElementById(id);
  const KEY = 'car-racing-game.best';
  const SETTINGS_KEY = 'car-racing-game.settings';
  const STEP = 1 / 60;

  const view = window.Renderer.create($('view'));
  const keys = new Set(), touch = { left: false, right: false, brake: false, nitro: false };
  const coarse = matchMedia('(pointer: coarse)').matches;
  let mode = 'menu', race = null, acc = 0, last = 0, steer = 0, msgTimer = 0, shownPos = 0, bumpAt = 0, resultsAt = 0, muted = false;

  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const save = b => { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* storage unavailable: records are not kept */ } };
  let best = load();
  for (const l of ['easy', 'normal', 'hard']) if (best[l]) { best['coast.' + l] ??= best[l]; delete best[l]; } // records from before there were several tracks

  const settings = { track: 'coast', weather: 'clear', level: 'normal' };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY))); } catch { /* defaults */ }
  const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* this visit only */ } };
  const pickWeather = w => (w === 'random' ? R.WEATHER[Math.floor(Math.random() * R.WEATHER.length)] : w);
  let demo = newDemo();

  function newDemo() { // calm drive behind the menu
    const d = R.createRace({ track: window.Tracks.build(settings.track), weather: settings.weather === 'random' ? 'clear' : settings.weather, seed: 3, car: window.Garage.car() });
    d.state = 'finished'; d.player.finish = 1; d.player.lapTimes = [1, 1, 1]; d.player.z = 30 * R.SEG;
    return d;
  }

  function show(screen) {
    for (const id of ['menu', 'garage', 'records', 'online', 'lobby', 'pause', 'results']) $(id).hidden = id !== screen;
    $('hud').hidden = mode === 'menu' || mode === 'results';
    $('pauseNote').hidden = !online(); $('restart').hidden = online(); $('reactions').hidden = !online();
    $('touch').hidden = !(coarse && mode === 'race');
    const btn = screen && $(screen).querySelector('[data-focus]');
    if (btn) btn.focus({ preventScroll: true });
  }
  function menu() { mode = 'menu'; race = null; demo = newDemo(); window.Sound.quiet(); paintBest(); show('menu'); }
  const online = () => !!(race && race.net);
  function startRace() { begin(R.createRace({ track: window.Tracks.build(settings.track), weather: pickWeather(settings.weather), difficulty: settings.level, car: window.Garage.car() })); }
  function begin(newRace) {
    window.Sound.start(); window.Sound.play('beep');
    race = newRace;
    window.Sprites.trim(); $('feed').replaceChildren();
    mode = 'race'; acc = 0; steer = 0; shownPos = 0; keys.clear();
    $('message').textContent = ''; $('lapList').innerHTML = '';
    show(null); document.activeElement && document.activeElement.blur();
  }
  function pause() { if (mode !== 'race' || race.state === 'finished') return; mode = 'pause'; keys.clear(); window.Sound.quiet(); show('pause'); }
  function resume() { mode = 'race'; keys.clear(); show(null); }

  function finish() {
    if (online()) window.Online.finished(race.player.finish);
    const mine = race, level = `${race.track.id}.${race.level}`, p = race.player, b = best[level] || {};
    const lap = Math.min(...p.lapTimes), newRace = !b.race || p.finish < b.race, newLap = !b.lap || lap < b.lap;
    const won = window.Garage.earn(race.position(), race.level);
    best[level] = { race: newRace ? p.finish : b.race, lap: newLap ? lap : b.lap }; save(best);
    setTimeout(() => {
      if (race !== mine) return;
      mode = 'results';
      paintResults();
      $('resNote').textContent = [t('bestLap', { time: R.formatTime(lap) }), newRace ? t('newRaceRecord') : newLap ? t('newLapRecord') : t('raceRecord', { time: R.formatTime(b.race) })].join(', ');
      $('again').hidden = online(); $('toMenu2').textContent = t(online() ? 'backToRoom' : 'menu');
      $('resCoins').textContent = won ? t('earned', { n: won }) : '';
      window.Records.offer(mine.track.id, mine.player.finish, mine.player.body);
      window.Sound.quiet(); show('results');
    }, 2600);
  }

  function paintResults() {
    const rows = race.results(), me = rows.find(r => r.isPlayer);
    $('resTitle').textContent = me.place === 1 ? t('win') : t('places')[me.place - 1];
    $('resBody').replaceChildren(...rows.map(r => {
      const tr = document.createElement('tr'), dot = document.createElement('i');
      if (r.isPlayer) tr.className = 'me';
      dot.style.background = r.color;
      // Names of other players are untrusted, so they only ever go in as text
      tr.insertCell().textContent = r.place;
      tr.insertCell().append(dot, r.isPlayer ? t('you') : r.name);
      tr.insertCell().textContent = (r.estimated ? '≈ ' : '') + R.formatTime(r.time);
      return tr;
    }));
  }

  function input() {
    const k = (...c) => c.some(x => keys.has(x));
    const want = (k('ArrowRight', 'KeyD') || touch.right ? 1 : 0) - (k('ArrowLeft', 'KeyA') || touch.left ? 1 : 0);
    steer += R.clamp(want - steer, -STEP * 7, STEP * 7); // keys turn the wheel gradually, not instantly
    const brake = k('ArrowDown', 'KeyS') || touch.brake;
    return { steer, brake, throttle: k('ArrowUp', 'KeyW') || (coarse && !brake), nitro: k('Space', 'ShiftLeft', 'ShiftRight') || touch.nitro };
  }

  function say(text, sec = 1.4) { const m = $('message'); m.textContent = text; m.classList.remove('pop'); void m.offsetWidth; m.classList.add('pop'); msgTimer = sec; }

  function handle(events, now) {
    for (const e of events) {
      if (e === 'bump' || e === 'scrape') { if (now - bumpAt < 260) continue; bumpAt = now; }
      window.Sound.play(e);
      if (e === 'crash' || e === 'bump' || e === 'scrape') view.hit(e === 'crash');
      if (e === 'beep') say(String(Math.ceil(race.countdown)), 0.95);
      if (e === 'go') say(t('go'), 1);
      if (e === 'lap') {
        const laps = race.player.lapTimes, i = laps.length;
        $('lapList').insertAdjacentHTML('beforeend', `<li>${i}. ${R.formatTime(laps[i - 1])}</li>`);
        if (i < R.LAPS) say(i === R.LAPS - 1 ? t('finalLap') : t('lapCalls')[i]);
      }
      if (e === 'finish') { say(t('finish'), 2.4); finish(); }
    }
  }

  function hud() {
    const p = race.player, pos = race.position();
    if (pos !== shownPos) { $('pos').textContent = pos; shownPos = pos; }
    $('lap').textContent = `${race.lap()}/${R.LAPS}`;
    $('time').textContent = R.formatTime(p.finish != null ? p.finish : race.time);
    $('speed').textContent = Math.round(p.speed * R.KMH);
    $('nitroFill').style.transform = `scaleX(${p.nitro.toFixed(3)})`;
    $('nitro').dataset.state = p.boosting ? 'on' : p.draft ? 'draft' : '';
    $('nitroText').textContent = p.draft && !p.boosting ? t('slipstream') : t('nitro');
    const total = race.L * R.LAPS;
    for (const c of [p, ...race.cars]) {
      if (c.kind === 'traffic') continue;
      if (!c.dot || !c.dot.isConnected) {
        if (c === p) $('dots').innerHTML = '';
        c.dot = document.createElement('i'); c.dot.style.background = c.color; if (c === p) c.dot.className = 'me'; $('dots').append(c.dot);
      }
      c.dot.style.left = (R.clamp(c.z / total, 0, 1) * 100).toFixed(2) + '%';
    }
  }

  /* Online races follow the shared clock and keep running in a paused or hidden window */
  function catchUp(now) {
    const target = window.Online.raceClock();
    for (let i = 0; i < 150 && race.clock() < target - STEP; i++) {
      const racing = mode === 'race', inp = racing ? input() : {};
      race.step(STEP, inp); race.player.braking = racing && inp.brake && race.state === 'racing';
      if (racing) handle(race.events, now); else if (race.events.includes('finish')) { mode = 'race'; show(null); handle(race.events, now); }
    }
    window.Online.sync(race);
  }
  setInterval(() => { if (document.hidden && online()) catchUp(performance.now()); }, 250);

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    if (online()) catchUp(now);
    if (mode === 'race') {
      if (!online()) acc += dt;
      while (acc >= STEP) {
        const inp = input();
        race.step(STEP, inp); race.player.braking = inp.brake && race.state === 'racing';
        handle(race.events, now); acc -= STEP;
      }
      if (msgTimer > 0 && (msgTimer -= dt) <= 0) $('message').textContent = '';
      const p = race.player;
      window.Sound.engine(p.speed / R.MAX_SPEED, race.state === 'racing' && !p.braking && p.speed > 0, p.boosting, Math.abs(p.x) > 1);
      view.draw(race, dt); hud();
    } else if (mode === 'results') {
      if (!online()) race.step(STEP, {});
      else if (now - resultsAt > 500) { resultsAt = now; paintResults(); }
      view.draw(race, dt);
    } else if (mode === 'pause') view.draw(race, 0);
    else { demo.step(STEP, {}); view.draw(demo, dt, 0.25); }
    requestAnimationFrame(frame);
  }

  function paintBest() {
    const b = best[`${settings.track}.${settings.level}`];
    $('best').textContent = b ? t('best', { race: R.formatTime(b.race), lap: R.formatTime(b.lap) }) : t('noBest');
  }
  function paintMute() { $('mute').textContent = t(muted ? 'soundOff' : 'soundOn'); $('mute').setAttribute('aria-pressed', String(muted)); }
  function mute() { muted = window.Sound.toggle(); paintMute(); }

  function buildLanguagePicker() {
    $('languages').innerHTML = I18n.languages.map(l => `<label><input type="radio" name="language" value="${l}"${l === I18n.language ? ' checked' : ''}><span lang="${l}">${window.LOCALES[l].languageName}</span></label>`).join('');
    for (const r of document.querySelectorAll('input[name=language]')) r.addEventListener('change', () => I18n.set(r.value));
    // Text that depends on game state is repainted here; static text is handled by I18n.apply()
    I18n.onChange(() => { paintBest(); paintMute(); $('posTotal').textContent = t('placeOf', { total: R.FIELD }); });
    I18n.apply();
  }

  addEventListener('keydown', e => {
    if (e.target.matches && e.target.matches('input[type=text]')) return;
    if (/^(Arrow|Space)/.test(e.code) && mode === 'race') e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'KeyM') return mute();
    if (mode === 'race' && e.code === 'KeyH') return online() ? window.Online.react(0) : window.Sound.horn(1);
    if (mode === 'race' && online() && /^Digit[1-5]$/.test(e.code)) return window.Online.react(+e.code[5]);
    if (e.code === 'KeyP' || e.code === 'Escape') return mode === 'race' ? pause() : mode === 'pause' ? resume() : undefined;
    if (mode === 'race') keys.add(e.code);
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  for (const b of document.querySelectorAll('#touch [data-k]')) {
    const set = v => e => { e.preventDefault(); touch[b.dataset.k] = v; b.classList.toggle('on', v); };
    b.addEventListener('pointerdown', set(true));
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, set(false));
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  const change = key => v => { settings[key] = v; saveSettings(); paintBest(); demo = newDemo(); };
  choice('trackChoice', 'track', window.Tracks.IDS, settings.track, change('track'));
  choice('weatherChoice', 'weather', [...R.WEATHER, 'random'], settings.weather, change('weather'));
  choice('levelChoice', 'difficulty', ['easy', 'normal', 'hard'], settings.level, change('level'));
  window.Garage.init({ show, changed: () => { demo = newDemo(); } });
  window.Records.init({ show, track: () => settings.track });
  $('start').onclick = startRace; $('again').onclick = startRace; $('restart').onclick = startRace;
  $('resume').onclick = resume; $('toMenu').onclick = exit; $('toMenu2').onclick = exit; $('mute').onclick = mute; $('pauseBtn').onclick = pause;

  function exit() { if (!online()) return menu(); const again = mode === 'results'; menu(); if (again) window.Online.backToRoom(); else window.Online.leave(); }

  buildLanguagePicker();
  window.Online.init({
    show, menu, say,
    begin: ({ track, ...options }) => begin(R.createRace({ ...options, track: window.Tracks.build(track), car: { body: window.Garage.car().body, stats: window.Cars.stats(window.Garage.car().body) } })),
    race: () => (online() ? race : null),
  });

  window.__game = { get race() { return race; }, get mode() { return mode; } };
  const ready = document.fonts ? Promise.all(['italic 700 40px "Barlow Condensed"', '600 20px "Barlow Condensed"'].map(f => document.fonts.load(f, 'AƏ1'))) : Promise.resolve();
  ready.catch(() => {}).then(() => { menu(); window.Online.openInvite(); requestAnimationFrame(frame); });
})();
