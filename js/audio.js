/* No sound files: the engine, impacts and signals are synthesized with WebAudio. */
(function (root) {
  'use strict';
  let ac = null, master, engA, engB, filt, engGain, wind, muted = false;

  function start() {
    if (ac) { ac.resume(); return; }
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
    filt = ac.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 400;
    engGain = ac.createGain(); engGain.gain.value = 0;
    engA = ac.createOscillator(); engA.type = 'sawtooth';
    engB = ac.createOscillator(); engB.type = 'square';
    engA.connect(filt); engB.connect(filt); filt.connect(engGain); engGain.connect(master); engA.start(); engB.start();
    const src = ac.createBufferSource(); src.buffer = noise(2); src.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.4;
    wind = ac.createGain(); wind.gain.value = 0; src.connect(bp); bp.connect(wind); wind.connect(master); src.start();
  }
  function noise(sec) {
    const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function engine(pct, throttle, boost, off) {
    if (!ac) return;
    const gears = 5, g = Math.min(gears - 1, Math.floor(pct * gears)), inG = Math.min(1.25, pct * gears - g);
    const f = 48 + inG * 52 + g * 9 + (boost ? 26 : 0), t = ac.currentTime;
    engA.frequency.setTargetAtTime(f, t, 0.05); engB.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    filt.frequency.setTargetAtTime(260 + pct * 900 + (throttle ? 380 : 0), t, 0.08);
    engGain.gain.setTargetAtTime(0.1 + (throttle ? 0.07 : 0), t, 0.08);
    wind.gain.setTargetAtTime(pct * pct * 0.09 + (boost ? 0.12 : 0) + (off ? 0.16 * Math.min(1, pct * 3) : 0), t, 0.1);
  }
  function quiet() { if (ac) { engGain.gain.setTargetAtTime(0, ac.currentTime, 0.1); wind.gain.setTargetAtTime(0, ac.currentTime, 0.1); } }
  function tone(f, d, type = 'square', v = 0.16, at = 0) {
    if (!ac) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + d);
  }
  function crash(hard) {
    if (!ac) return;
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(), t = ac.currentTime, d = hard ? 0.5 : 0.18;
    s.buffer = noise(d); f.type = 'lowpass'; f.frequency.value = hard ? 1400 : 800;
    g.gain.setValueAtTime(hard ? 0.6 : 0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(f); f.connect(g); g.connect(master); s.start();
  }
  function horn(volume) { for (const f of [392, 494]) tone(f, 0.45, 'sawtooth', 0.14 * volume); }
  const play = {
    beep: () => tone(440, 0.25), go: () => tone(880, 0.6),
    lap: () => { tone(660, 0.14); tone(880, 0.24, 'square', 0.16, 0.14); },
    finish: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.3, i * 0.14)),
    crash: () => crash(true), bump: () => crash(false), scrape: () => crash(false),
  };
  function toggle() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; }
  root.Sound = { start, engine, quiet, toggle, horn, play: n => play[n] && play[n]() };
})(window);
