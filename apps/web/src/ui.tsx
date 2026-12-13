import { useMemo, type ReactNode } from "react";
import type { RoleId } from "@rrm/engine";
import { ROLES } from "@rrm/engine";
import { CharacterArt } from "./characters";
import { DICTS, fmt, TELUGU_NAMES } from "./i18n";
import { useStore } from "./store";
import { sfx, buzz } from "./sound";

export function useT() {
  const { settings } = useStore();
  const d = DICTS[settings.lang];
  return { d, lang: settings.lang, f: (s: string, v?: Record<string, string | number>) => fmt(s, v) };
}

export function Background() {
  const { settings } = useStore();
  const dots = useMemo(
    () => Array.from({ length: 18 }, (_, i) => ({ left: (i * 53) % 100, delay: (i * 1.7) % 9, dur: 9 + ((i * 7) % 8) })),
    [],
  );
  return (
    <>
      <div className="app-bg" />
      <svg className="palace" viewBox="0 0 400 200" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M150 120 Q150 60 200 40 Q250 60 250 120" /><path d="M200 40 V22 M196 26 h8" />
          <path d="M90 130 Q90 95 120 82 Q150 95 150 130" /><path d="M250 130 Q250 95 280 82 Q310 95 310 130" />
          <path d="M40 140 Q40 118 60 108 Q80 118 80 140" /><path d="M320 140 Q320 118 340 108 Q360 118 360 140" />
          <path d="M20 200 V140 H380 V200" />
          {[60, 110, 160, 200, 240, 290, 340].map((x) => <path key={x} d={`M${x - 14} 200 V172 Q${x - 14} 156 ${x} 152 Q${x + 14} 156 ${x + 14} 172 V200`} />)}
        </g>
      </svg>
      {!settings.reducedMotion && (
        <div className="particles" aria-hidden="true">
          {dots.map((p, i) => <i key={i} style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }} />)}
        </div>
      )}
    </>
  );
}

export function TopBar({ title, onBack, right }: { title?: ReactNode; onBack?: () => void; right?: ReactNode }) {
  const { d } = useT();
  return (
    <div className="topbar">
      {onBack ? <button className="icon-btn" aria-label={d.back} onClick={() => { sfx.tap(); onBack(); }}>‹</button> : <span style={{ width: 44 }} />}
      <h2>{title}</h2>
      {right ?? <span style={{ width: 44 }} />}
    </div>
  );
}

export function Avatar({ name, color, size = "" }: { name: string; color: string; size?: "" | "sm" | "lg" }) {
  return <div className={`avatar ${size}`} style={{ background: color }} aria-hidden="true">{(name.trim()[0] || "?").toUpperCase()}</div>;
}

export function RoleName({ role }: { role: RoleId }) {
  const { d, lang } = useT();
  return <>{d.roles[role].name}{lang === "en" && <small>{TELUGU_NAMES[role]}</small>}</>;
}

interface CardProps {
  role?: RoleId; flipped?: boolean; taken?: boolean; owner?: string; width?: number;
  onClick?: () => void; label?: string;
}
export function PlayingCard({ role, flipped, taken, owner, width = 88, onClick, label }: CardProps) {
  const h = Math.round(width * 1.45);
  return (
    <button
      className={`card ${flipped ? "flipped" : ""} ${taken ? "taken" : ""} ${width < 80 ? "small" : ""}`}
      style={{ width, height: h }}
      onClick={onClick ? () => { buzz(); onClick(); } : undefined}
      disabled={!onClick}
      aria-label={label}
    >
      <div className="card-inner">
        <div className="card-face card-back">
          <svg viewBox="0 0 40 40" width={width * 0.45} aria-hidden="true">
            <path d="M6 30 L8 12 L15 20 L20 8 L25 20 L32 12 L34 30 Z" fill="#F3D77A" stroke="#8C6A17" strokeWidth="1.5" />
            <rect x="5" y="29" width="30" height="5" rx="1.5" fill="#F3D77A" stroke="#8C6A17" strokeWidth="1.2" />
          </svg>
        </div>
        <div className="card-face card-front">
          {role && <>
            <div className="art"><CharacterArt role={role} size={width} /></div>
            <div className="nm"><RoleName role={role} /></div>
          </>}
        </div>
      </div>
      {owner && <span className="card-owner">{owner}</span>}
    </button>
  );
}

export function BigCard({ role }: { role: RoleId }) {
  return (
    <div className="big-card">
      <CharacterArt role={role} size={260} />
      <div className="nm"><RoleName role={role} /></div>
    </div>
  );
}

export function rolePointsText(role: RoleId, d: (typeof DICTS)["en"]): string {
  if (role === "mantri") return d.pointsCorrectOnly;
  if (role === "donga") return d.pointsEscape;
  return fmt(d.points, { n: ROLES[role].points.toLocaleString("en-IN") });
}

export function TimerRing({ total, left }: { total: number; left: number }) {
  const { d, f } = useT();
  const r = 16, c = 2 * Math.PI * r, frac = Math.max(0, left) / total;
  return (
    <div className={`timer ${left <= 5 ? "low" : ""}`} role="timer" aria-live="off" aria-label={f(d.timeLeft, { n: left })}>
      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r={r} fill="none" stroke="rgba(255,255,255,.2)" strokeWidth="4" />
        <circle cx="20" cy="20" r={r} fill="none" stroke="currentColor" strokeWidth="4" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} strokeLinecap="round" style={{ transition: "stroke-dashoffset 1s linear" }} />
      </svg>
      <span>{Math.max(0, left)}</span>
    </div>
  );
}

export function Confetti() {
  const pieces = useMemo(() => Array.from({ length: 70 }, (_, i) => ({
    left: (i * 37) % 100, delay: (i % 14) * 0.18, dur: 2.6 + (i % 5) * 0.5,
    color: ["#F3D77A", "#D4AF37", "#B0283A", "#1F7A5C", "#F5E8CC", "#6A4BA8"][i % 6],
  })), []);
  return <div className="confetti" aria-hidden="true">{pieces.map((p, i) => <i key={i} style={{ left: `${p.left}%`, background: p.color, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }} />)}</div>;
}

export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} aria-pressed={o.v === value} onClick={() => { sfx.tap(); onChange(o.v); }}>{o.label}</button>
      ))}
    </div>
  );
}
