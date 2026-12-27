/// <reference types="vite/client" />
// Owner-supplied outcome clips, with original Web Audio effects as a fallback.
import wrongClip from "./assets/audio/faahh.mp3?url";
import correctClip from "./assets/audio/kumari21f.mp3?url";
import winnerClip from "./assets/audio/akash-v.mp3?url";
import dongaClip from "./assets/audio/gogogogo.mp3?url";
import { store, useStore } from "./store";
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

const clips = { fail: wrongClip, success: correctClip, victory: winnerClip, donga: dongaClip };
type Clip = keyof typeof clips;
const buffers = new Map<Clip, AudioBuffer>();
const pending = new Map<Clip, Promise<void>>();
let activeClip: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

function stopClip() {
  if (!activeClip) return;
  const { source, gain } = activeClip;
  activeClip = null;
  try { source.stop(); } catch { /* already ended */ }
  source.disconnect(); gain.disconnect();
}

// Preload and decode on the first real interaction. The same Web Audio context
// handles both the clips and the existing synth sounds, including mobile audio unlock.
export function prepareOutcomeSounds(): Promise<void> {
  if (!store.get().settings.sound) return Promise.resolve();
  const c = ac(); if (!c) return Promise.resolve();
  const tasks = (Object.keys(clips) as Clip[]).map(key => {
    if (buffers.has(key)) return Promise.resolve();
    const existing = pending.get(key); if (existing) return existing;
    const task = fetch(clips[key]).then(r => {
      if (!r.ok) throw new Error("Audio asset unavailable");
      return r.arrayBuffer();
    }).then(bytes => c.decodeAudioData(bytes)).then(buffer => { buffers.set(key, buffer); })
      .catch(() => { /* original tone fallback */ }).finally(() => { pending.delete(key); });
    pending.set(key, task);
    return task;
  });
  return Promise.all(tasks).then(() => {});
}

function outcome(key: Clip, fallback: () => void) {
  const s = store.get().settings;
  stopClip();
  if (!s.sound || s.volume <= 0) return;
  const c = ac(), buffer = buffers.get(key);
  if (!c || !buffer || c.state !== "running") {
    void prepareOutcomeSounds();
    fallback();
    return;
  }
  try {
    const source = c.createBufferSource(), gain = c.createGain();
    source.buffer = buffer;
    gain.gain.value = s.volume;
    source.connect(gain).connect(c.destination);
    activeClip = { source, gain };
    source.onended = () => {
      if (activeClip?.source === source) activeClip = null;
      source.disconnect(); gain.disconnect();
    };
    source.start();
    lastSound = performance.now();
  } catch { stopClip(); fallback(); }
}

const successTone = () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.075, 0.28, "triangle", 0.17)); };
const failTone = () => { [330, 247, 165].forEach((f, i) => tone(f, i * 0.10, 0.22, "triangle", 0.17)); };
const victoryTone = () => { [523, 523, 523, 698, 880, 784, 1046].forEach((f, i) => tone(f, i * 0.16, 0.4, "triangle", 0.13)); };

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
  confirm: successTone, // ordinary non-game confirmation
  success: () => outcome("success", successTone),
  fail: () => outcome("fail", failTone),
  victory: () => outcome("victory", victoryTone),
  donga: () => outcome("donga", () => { tone(392, 0, .25, "triangle", .14); tone(294, .28, .35, "triangle", .14); }),
};

export function buzz(ms = 15) {
  if (!store.get().settings.vibration) return;
  try { navigator.vibrate?.(ms); } catch { /* not supported */ }
}

/** Unlock playback from a real interaction and provide feedback for controls without a custom effect. */
export function useInteractionSounds() {
  const { settings } = useStore();
  useEffect(() => {
    if (!settings.sound || settings.volume <= 0) stopClip();
    else if (activeClip) activeClip.gain.gain.value = settings.volume;
  }, [settings.sound, settings.volume]);
  useEffect(() => {
    const unlock = () => { if (store.get().settings.sound) void prepareOutcomeSounds(); };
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
      stopClip();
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
