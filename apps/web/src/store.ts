import { useEffect, useState } from "react";
import type { Lang } from "./i18n";

export type ThemeId = "maroon" | "midnight" | "emerald" | "golden" | "ivory";

export interface Settings {
  lang: Lang;
  theme: ThemeId;
  sound: boolean;
  volume: number;       // 0..1
  vibration: boolean;
  reducedMotion: boolean;
}

export interface Profile { name: string; color: number; }

export interface Record_ {
  games: number;
  wins: number;
  best: number;
}

const KEY = "rrm.v1";

interface Saved { settings: Settings; profile: Profile | null; record: Record_; }

const prefersReduced = () => {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
};

const defaults = (): Saved => ({
  settings: { lang: "en", theme: "maroon", sound: true, volume: 0.6, vibration: true, reducedMotion: prefersReduced() },
  profile: null,
  record: { games: 0, wins: 0, best: 0 },
});

function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const d = defaults();
    const s = JSON.parse(raw) as Partial<Saved>;
    return { settings: { ...d.settings, ...s.settings }, profile: s.profile ?? null, record: { ...d.record, ...s.record } };
  } catch { return defaults(); }
}

let state: Saved = load();
const listeners = new Set<() => void>();

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable: keep in memory */ }
  listeners.forEach((l) => l());
}

export const store = {
  get: () => state,
  setSettings(p: Partial<Settings>) { state = { ...state, settings: { ...state.settings, ...p } }; save(); },
  setProfile(p: Profile) { state = { ...state, profile: p }; save(); },
  addGame(score: number, won: boolean) {
    const r = state.record;
    state = { ...state, record: { games: r.games + 1, wins: r.wins + (won ? 1 : 0), best: Math.max(r.best, score) } };
    save();
  },
  resetRecord() { state = { ...state, record: { games: 0, wins: 0, best: 0 } }; save(); },
};

export function useStore(): Saved {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((x) => x + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return state;
}

/** Avatar colours (also used for bots). */
export const AVATAR_COLORS = ["#D4AF37", "#B8323F", "#1F7A5C", "#6A4BA8", "#C46A1E", "#2F6FA8", "#A8326F", "#5E7A1F"];
