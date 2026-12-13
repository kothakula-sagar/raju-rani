// Original sound effects, synthesised with the Web Audio API (no audio files, nothing to license).
import { store } from "./store";

let ctx: AudioContext | null = null;
function ac(): AudioContext | null {
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch { return null; }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.2) {
  const s = store.get().settings;
  if (!s.sound) return;
  const c = ac(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  const t = c.currentTime + start, v = gain * s.volume;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(v, 0.0002), t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + dur + 0.05);
}

function noise(start: number, dur: number, gain = 0.08) {
  const s = store.get().settings;
  if (!s.sound) return;
  const c = ac(); if (!c) return;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
  f.type = "bandpass"; f.frequency.value = 2500;
  g.gain.value = gain * s.volume;
  src.buffer = buf; src.connect(f).connect(g).connect(c.destination);
  src.start(c.currentTime + start);
}

export const sfx = {
  tap: () => tone(660, 0, 0.08, "triangle", 0.12),
  select: () => { tone(520, 0, 0.08, "triangle", 0.14); tone(780, 0.06, 0.1, "triangle", 0.12); },
  flip: () => { noise(0, 0.12, 0.12); tone(880, 0.05, 0.12, "sine", 0.08); },
  shuffle: () => { for (let i = 0; i < 6; i++) noise(i * 0.12, 0.09, 0.1); },
  tick: () => tone(1200, 0, 0.05, "square", 0.05),
  announce: () => { [392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.14, 0.35, "sawtooth", 0.06)); tone(1046, 0.6, 0.6, "triangle", 0.1); },
  success: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.3, "triangle", 0.13)); },
  fail: () => { [392, 330, 262].forEach((f, i) => tone(f, i * 0.16, 0.35, "sawtooth", 0.07)); },
  victory: () => { [523, 523, 523, 698, 880, 784, 1046].forEach((f, i) => tone(f, i * 0.16, 0.4, "triangle", 0.13)); },
};

export function buzz(ms = 15) {
  if (!store.get().settings.vibration) return;
  try { navigator.vibrate?.(ms); } catch { /* not supported */ }
}
