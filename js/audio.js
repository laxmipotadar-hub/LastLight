// All sound is synthesised with the Web Audio API: no audio files to download.
// Mixer: master -> { sfx, ambience, engine, music }.

let actx = null, bus = null, noiseBuf = null, volume = 0.9;
export function setVolume(v) { volume = v; if (bus) bus.master.gain.setTargetAtTime(v, actx.currentTime, 0.05); }

export function audio() {
  if (!actx) {
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    const g = (v, to) => { const n = actx.createGain(); n.gain.value = v; n.connect(to); return n; };
    const master = g(volume, actx.destination);
    bus = { master, sfx: g(1, master), amb: g(0.0, master), eng: g(0.0, master), music: g(0.0, master) };
    const len = actx.sampleRate * 3; noiseBuf = actx.createBuffer(1, len, actx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  if (actx.state === "suspended") actx.resume();
  return actx;
}

function out(dest, pan) {
  if (!pan || !actx.createStereoPanner) return dest;
  const p = actx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(dest); return p;
}
export function tone(freq, dur = 0.15, type = "sine", vol = 0.15, delay = 0, pan = 0, slideTo = 0) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out(bus.sfx, pan)); o.start(t); o.stop(t + dur + 0.05);
}
// filtered noise burst (splashes, crashes, scrapes, slaps)
function burst(dur, type, freq, q, vol, delay = 0, pan = 0, freqTo = 0) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + delay, src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = noiseBuf; src.playbackRate.value = 0.8 + Math.random() * 0.4;
  f.type = type; f.frequency.setValueAtTime(freq, t); if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + dur); f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out(bus.sfx, pan)); src.start(t, Math.random() * 2); src.stop(t + dur + 0.05);
}

export const sfx = {
  pick:   () => { burst(0.5, "bandpass", 900, 0.8, 0.5, 0, 0, 300); tone(523, .14, "triangle", .14, .12); tone(659, .14, "triangle", .14, .22); tone(784, .3, "triangle", .14, .32); },
  dock:   () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, .25, "triangle", .12, i * .1)); tone(1568, .5, "sine", .06, .45); },
  hit:    () => { tone(70, .4, "sine", .5, 0, 0, 40); burst(0.35, "lowpass", 900, 1, 0.6); burst(0.6, "bandpass", 2400, 3, 0.18, 0.05); },
  scrape: () => { burst(0.5, "bandpass", 500, 1.5, 0.35, 0, 0, 220); tone(90, .25, "triangle", .12); },
  select: () => { tone(880, .1, "triangle", .1); tone(1320, .18, "triangle", .09, .08); },
  tick:   (p) => { tone(500 + p * 700, .05, "sine", .03); },
  coin:   () => { tone(1319, .08, "square", .05); tone(1976, .2, "square", .05, .07); },
  buy:    () => { [659, 784, 988, 1319].forEach((f, i) => tone(f, .16, "triangle", .1, i * .07)); },
  slap:   (v = 1) => { burst(0.22, "lowpass", 700, 0.7, 0.25 * v, 0, (Math.random() - 0.5) * 0.6, 250); },
  splash: (v = 1, pan = 0) => { burst(0.7, "bandpass", 1400, 0.6, 0.35 * v, 0, pan, 400); },
  heli:   () => { for (let i = 0; i < 14; i++) burst(0.08, "lowpass", 300, 1, 0.25 * (1 - Math.abs(i - 7) / 8), i * 0.11); },
  thunder: () => {
    const a = audio(); if (!a) return;
    const len = a.sampleRate * 3, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { last = last * 0.985 + (Math.random() * 2 - 1) * 0.15; d[i] = last * Math.pow(1 - i / len, 2) * (i < a.sampleRate * 0.08 ? 2.5 : 1); }
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    f.type = "lowpass"; f.frequency.value = 420; g.gain.value = 1.8; src.buffer = buf; src.connect(f).connect(g).connect(bus.sfx); src.start();
  },
  // a two-note whistle, panned left/right and quieter with distance
  whistle: (pan, vol) => { tone(1900, .16, "sine", vol, 0, pan); tone(2350, .22, "sine", vol, .16, pan); },
  // a short "help!" call: a falling vowel-like tone
  help: (pan, vol) => { tone(620, .32, "sawtooth", vol * 0.35, 0, pan, 420); tone(1240, .32, "sine", vol * 0.25, 0, pan, 840); },
};

// ---------------------------------------------------------------- continuous loops: water, rain, wind, engine
let loops = null;
function loopNoise(type, freq, q, dest) {
  const src = actx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = actx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = actx.createGain(); g.gain.value = 0; src.connect(f).connect(g).connect(dest); src.start();
  return { f, g };
}
export function startLoops() {
  if (loops || !audio()) return;
  const water = loopNoise("lowpass", 420, 0.6, bus.amb);
  const water2 = loopNoise("bandpass", 1100, 0.7, bus.amb);
  const rain = loopNoise("highpass", 2600, 0.3, bus.amb);
  const wind = loopNoise("bandpass", 380, 2.5, bus.amb);
  // engine: two detuned sawtooths through a low-pass filter, plus a little noise
  const lp = actx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 500; lp.connect(bus.eng);
  const o1 = actx.createOscillator(), o2 = actx.createOscillator(); o1.type = "sawtooth"; o2.type = "square";
  const og = actx.createGain(); og.gain.value = 0.18; o1.connect(og); o2.connect(og); og.connect(lp); o1.start(); o2.start();
  const eNoise = loopNoise("bandpass", 900, 1.2, bus.eng);
  bus.amb.gain.value = 1;
  loops = { water, water2, rain, wind, o1, o2, lp, eNoise, t: 0 };
}

// called every frame: speed in m/s, playing = boat is out on the water
export function updateLoops(dt, { speed = 0, maxSpeed = 13, playing = false, rain = 0, storm = false, waves = 1 } = {}) {
  if (!loops) return;
  const L = loops, now = actx.currentTime; L.t += dt;
  const set = (p, v) => p.setTargetAtTime(v, now, 0.25);
  const swell = 0.75 + 0.25 * Math.sin(L.t * 0.7) * Math.sin(L.t * 0.23 + 1);
  set(L.water.g.gain, (0.05 + 0.05 * waves) * swell); set(L.water.f.frequency, 300 + 200 * swell);
  set(L.water2.g.gain, 0.012 * waves * swell + (playing ? speed * 0.0025 : 0));
  set(L.rain.g.gain, rain * 0.09); set(L.wind.g.gain, storm ? 0.05 + 0.04 * Math.sin(L.t * 0.4) : 0.008);
  set(L.wind.f.frequency, 300 + 200 * Math.sin(L.t * 0.3));
  const k = Math.min(1.3, speed / maxSpeed);
  set(bus.eng.gain, playing ? 0.07 + 0.1 * k : 0);
  set(L.o1.frequency, 48 + 70 * k); set(L.o2.frequency, 49.5 + 72 * k); set(L.lp.frequency, 280 + 900 * k);
  set(L.eNoise.g.gain, 0.04 * k);
}

// ---------------------------------------------------------------- gentle generative music (soft pads + plucks)
let musicOn = true, musicTimer = null, chordI = 0;
const CHORDS = [[57, 60, 64, 69], [53, 57, 60, 65], [48, 52, 55, 60], [55, 59, 62, 67]];   // Am  F  C  G
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function pad(freq, t, dur, vol) {
  const o = actx.createOscillator(), o2 = actx.createOscillator(), g = actx.createGain(), f = actx.createBiquadFilter();
  o.type = "triangle"; o2.type = "sine"; o.frequency.value = freq; o2.frequency.value = freq * 1.003; f.type = "lowpass"; f.frequency.value = 1400;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 1.6); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  o.connect(f); o2.connect(f); f.connect(g).connect(bus.music); o.start(t); o2.start(t); o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
}
function bar() {
  if (!actx || !musicOn) return;
  const t = actx.currentTime + 0.05, ch = CHORDS[chordI % CHORDS.length]; chordI++;
  ch.forEach((m) => pad(mtof(m - 12), t, 6.2, 0.022));
  for (let i = 0; i < 4; i++) if (Math.random() < 0.7) {
    const m = ch[Math.floor(Math.random() * ch.length)] + 12, tt = t + i * 1.5 + Math.random() * 0.2;
    const o = actx.createOscillator(), g = actx.createGain(); o.type = "sine"; o.frequency.value = mtof(m);
    g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.03, tt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, tt + 1.4);
    o.connect(g).connect(bus.music); o.start(tt); o.stop(tt + 1.5);
  }
}
export function startMusic() {
  if (!audio() || musicTimer) return;
  bus.music.gain.setTargetAtTime(musicOn ? 0.9 : 0, actx.currentTime, 0.5);
  bar(); musicTimer = setInterval(bar, 6000);
}
export function setMusic(on) { musicOn = on; if (bus) bus.music.gain.setTargetAtTime(on ? 0.9 : 0, actx.currentTime, 0.4); }
export const musicEnabled = () => musicOn;
