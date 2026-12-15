// Synthesised sound effects (Web Audio API) - no audio files needed.

let actx = null;

export function audio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no audio */ } }
  if (actx && actx.state === "suspended") actx.resume();
  return actx;
}

export function tone(freq, dur = 0.15, type = "sine", vol = 0.15, delay = 0, pan = 0) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = o.connect(g);
  if (a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node = node.connect(p); }
  node.connect(a.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

export const sfx = {
  pick:   () => { tone(523, .12, "triangle"); tone(659, .12, "triangle", .15, .1); tone(784, .2, "triangle", .15, .2); },
  dock:   () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, .18, "square", .07, i * .09)); },
  hit:    () => { tone(90, .3, "sawtooth", .25); tone(60, .35, "sine", .3); },
  select: () => { tone(880, .1, "triangle", .12); tone(1320, .15, "triangle", .1, .08); },
  coin:   () => { tone(988, .08, "triangle", .12); tone(1319, .12, "triangle", .1, .06); },
  heli:   () => { for (let i = 0; i < 6; i++) tone(140, .07, "sawtooth", .06, i * .09); },
  buy:    () => { [659, 784, 988, 1319].forEach((f, i) => tone(f, .14, "triangle", .1, i * .07)); },
  thunder: () => {
    const a = audio(); if (!a) return;
    const len = a.sampleRate * 2.2, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { last = last * 0.985 + (Math.random() * 2 - 1) * 0.15; d[i] = last * Math.pow(1 - i / len, 2); }
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    f.type = "lowpass"; f.frequency.value = 380; g.gain.value = 1.6; src.buffer = buf; src.connect(f).connect(g).connect(a.destination); src.start();
  },
  // A two-note whistle, panned left/right and quieter with distance.
  whistle: (pan, vol) => { tone(1900, .16, "sine", vol, 0, pan); tone(2350, .22, "sine", vol, .16, pan); },
};
