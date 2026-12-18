// Original sound effects, synthesised with the Web Audio API (no audio files, nothing to license).
import { store } from "./store";
import { useEffect, useRef } from "react";

let ctx: AudioContext | null = null;
let lastSound = -Infinity;
function ac(): AudioContext | null {
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.2) {
  const s = store.get().settings;
  if (!s.sound || s.volume <= 0) return;
  lastSound = performance.now();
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
  if (!s.sound || s.volume <= 0) return;
  lastSound = performance.now();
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
  tap: () => { tone(740, 0, 0.065, "triangle", 0.15); },
  swipe: (delay = 0) => { noise(delay, 0.19, 0.16); tone(540, delay + .03, .12, "sine", .045); },
  select: () => { tone(520, 0, 0.08, "triangle", 0.14); tone(780, 0.06, 0.1, "triangle", 0.12); },
  flip: () => { noise(0, 0.12, 0.12); tone(880, 0.05, 0.12, "sine", 0.08); },
  shuffle: () => { for (let i = 0; i < 6; i++) noise(i * 0.12, 0.09, 0.1); },
  tick: () => tone(990, 0, 0.08, "triangle", 0.13),
  countdown: (n: number) => { tone(n === 1 ? 1320 : 880, 0, n === 1 ? .22 : .1, "triangle", .18); if (n === 1) tone(1760, .12, .16, "sine", .12); },
  announce: () => { [392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.14, 0.35, "sawtooth", 0.06)); tone(1046, 0.6, 0.6, "triangle", 0.1); },
  success: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.075, 0.28, "triangle", 0.17)); },
  fail: () => { [330, 247, 165].forEach((f, i) => tone(f, i * 0.10, 0.22, "triangle", 0.17)); },
  victory: () => { [523, 523, 523, 698, 880, 784, 1046].forEach((f, i) => tone(f, i * 0.16, 0.4, "triangle", 0.13)); },
};

export function buzz(ms = 15) {
  if (!store.get().settings.vibration) return;
  try { navigator.vibrate?.(ms); } catch { /* not supported */ }
}

/** Unlock playback from a real interaction and provide feedback for controls without a custom effect. */
export function useInteractionSounds() {
  useEffect(() => {
    const unlock = () => { if (store.get().settings.sound) ac(); };
    const click = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target.closest("button, a[href], [role=button]") : null;
      if (!target || target.matches(":disabled,[aria-disabled=true]")) return;
      if (performance.now() - lastSound > 100) sfx.tap();
    };
    document.addEventListener("pointerdown", unlock, true);
    document.addEventListener("keydown", unlock, true);
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("pointerdown", unlock, true);
      document.removeEventListener("keydown", unlock, true);
      document.removeEventListener("click", click);
    };
  }, []);
}

/** Each final second is sounded only once, across clock updates and room snapshots. */
export function useCountdownSound(active: boolean, left: number, key: string, nextRound = false) {
  const last = useRef({ key: "", second: -1 });
  useEffect(() => {
    if (last.current.key !== key) last.current = { key, second: -1 };
    if (!active || left > 5 || left < 1 || last.current.second === left) return;
    last.current.second = left;
    if (nextRound) sfx.countdown(left); else sfx.tick();
  }, [active, left, key, nextRound]);
}
