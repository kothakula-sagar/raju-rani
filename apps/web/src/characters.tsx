// Original vector portraits for the seven royal characters.
// They are placeholders that can be swapped for finished illustrations: put
// src/assets/characters/<role>.webp in place and set USE_ART_FILES = true.
import { useId } from "react";
import type { RoleId } from "@rrm/engine";

export const ROLE_COLORS: Record<RoleId, { main: string; dark: string; glow: string }> = {
  raju:        { main: "#B0283A", dark: "#5c0f1d", glow: "#f0c75e" },
  rani:        { main: "#1F6B4F", dark: "#0b3326", glow: "#9fe0c0" },
  senapathi:   { main: "#7d8a98", dark: "#2f3640", glow: "#d9dfe6" },
  police:      { main: "#8a7440", dark: "#3d3215", glow: "#efe0a8" },
  vidushakudu: { main: "#E08A1E", dark: "#6b3a06", glow: "#7fe0e0" },
  mantri:      { main: "#5B3A8C", dark: "#2a1748", glow: "#d6c0ff" },
  donga:       { main: "#2B2B33", dark: "#0c0c10", glow: "#8f8fa3" },
};

const SKIN = "#C98B5E", SKIN_D = "#A96E45", HAIR = "#2a1a12", GOLD = "#E2B84A", GOLD_D = "#9a7420";

function Face({ mustache = true, grin = false, beard = false, lips = false }: { mustache?: boolean; grin?: boolean; beard?: boolean; lips?: boolean }) {
  return (
    <g>
      <ellipse cx="39" cy="72" rx="4" ry="6" fill={SKIN_D} />
      <ellipse cx="81" cy="72" rx="4" ry="6" fill={SKIN_D} />
      <rect x="52" y="86" width="16" height="20" fill={SKIN_D} />
      <ellipse cx="60" cy="70" rx="21" ry="24" fill={SKIN} />
      <path d="M48 63 q5 -3 9 0 M63 63 q5 -3 9 0" stroke={HAIR} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <ellipse cx="52.5" cy="69" rx="2.4" ry="2.8" fill="#1b0f0a" />
      <ellipse cx="67.5" cy="69" rx="2.4" ry="2.8" fill="#1b0f0a" />
      <path d="M60 72 l-2.5 7 h5" stroke={SKIN_D} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {beard && <path d="M40 74 q2 24 20 26 q18 -2 20 -26 q-4 10 -20 12 q-16 -2 -20 -12z" fill={HAIR} />}
      {mustache && <path d="M50 84 q5 -5 10 -1 q5 -4 10 1 q-5 1 -10 -0.5 q-5 1.5 -10 0.5z" fill={HAIR} />}
      {grin
        ? <path d="M51 87 q9 9 18 0 q-9 4 -18 0z" fill="#fff" stroke="#5a2a1a" strokeWidth="1.2" />
        : <path d="M53 89 q7 4 14 0" stroke={lips ? "#a3263a" : "#5a2a1a"} strokeWidth={lips ? 2.6 : 1.8} fill="none" strokeLinecap="round" />}
    </g>
  );
}

const Body = ({ fill, trim }: { fill: string; trim?: string }) => (
  <g>
    <path d="M8 150 C10 118 32 104 60 104 C88 104 110 118 112 150 Z" fill={fill} />
    {trim && <path d="M40 106 Q60 124 80 106" stroke={trim} strokeWidth="4" fill="none" />}
  </g>
);

function Portrait({ role }: { role: RoleId }) {
  switch (role) {
    case "raju":
      return (
        <g>
          <Body fill="#B0283A" trim={GOLD} />
          <path d="M30 150 L44 108 M90 150 L76 108" stroke={GOLD} strokeWidth="3" />
          <path d="M42 112 Q60 132 78 112" stroke={GOLD} strokeWidth="2.5" fill="none" />
          {[46, 53, 60, 67, 74].map((x, i) => <circle key={x} cx={x} cy={i === 2 ? 125 : 118 + Math.abs(2 - i) * -2 + 4} r="2.6" fill={i % 2 ? "#2f9e6b" : "#d6283c"} stroke={GOLD} strokeWidth="1" />)}
          <Face beard />
          <path d="M39 58 q21 -16 42 0 v-6 q-21 -12 -42 0z" fill={HAIR} />
          <path d="M37 52 L41 26 L50 40 L60 20 L70 40 L79 26 L83 52 Z" fill={GOLD} stroke={GOLD_D} strokeWidth="1.5" />
          <rect x="36" y="48" width="48" height="8" rx="2" fill={GOLD} stroke={GOLD_D} strokeWidth="1.5" />
          <circle cx="60" cy="52" r="3" fill="#d6283c" /><circle cx="46" cy="52" r="2" fill="#2f9e6b" /><circle cx="74" cy="52" r="2" fill="#2f9e6b" />
          <circle cx="60" cy="20" r="2.6" fill="#d6283c" /><circle cx="41" cy="26" r="2" fill="#fff" /><circle cx="79" cy="26" r="2" fill="#fff" />
        </g>
      );
    case "rani":
      return (
        <g>
          <path d="M34 60 q-6 30 4 52 h44 q10 -22 4 -52z" fill={HAIR} />
          <Body fill="#1F6B4F" />
          <path d="M70 104 Q100 112 108 150 H86 Q84 124 66 108z" fill="#2f8a66" stroke={GOLD} strokeWidth="2.5" />
          <path d="M44 110 Q60 126 76 110" stroke={GOLD} strokeWidth="3" fill="none" />
          <circle cx="60" cy="121" r="3.2" fill="#d6283c" stroke={GOLD} strokeWidth="1" />
          <Face mustache={false} lips />
          <path d="M38 66 q0 -26 22 -28 q22 2 22 28 q-6 -16 -22 -18 q-16 2 -22 18z" fill={HAIR} />
          <circle cx="60" cy="30" r="9" fill={HAIR} />
          <path d="M60 38 v10" stroke={GOLD} strokeWidth="1.6" /><circle cx="60" cy="50" r="2.6" fill="#d6283c" stroke={GOLD} strokeWidth="1" />
          <circle cx="60" cy="59" r="1.6" fill="#c41d3a" />
          <circle cx="38" cy="80" r="3" fill={GOLD} /><circle cx="82" cy="80" r="3" fill={GOLD} />
          <path d="M46 42 L50 34 L55 40 L60 31 L65 40 L70 34 L74 42" stroke={GOLD} strokeWidth="2" fill="none" />
        </g>
      );
    case "senapathi":
      return (
        <g>
          <Body fill="#7d8a98" />
          <path d="M22 132 q38 -14 76 0 M28 118 q32 -10 64 0" stroke="#4f5a66" strokeWidth="3" fill="none" />
          <path d="M40 106 Q60 120 80 106" stroke="#b8863b" strokeWidth="4" fill="none" />
          <path d="M96 150 L104 86" stroke="#c9ced6" strokeWidth="4" /><path d="M96 92 h16" stroke="#b8863b" strokeWidth="5" strokeLinecap="round" /><path d="M104 86 v-10" stroke="#5b3a1a" strokeWidth="5" />
          <Face />
          <path d="M37 64 q0 -32 23 -32 q23 0 23 32 h-4 q-2 -20 -19 -21 q-17 1 -19 21z" fill="#a7b0bb" stroke="#4f5a66" strokeWidth="1.5" />
          <path d="M60 32 v-6" stroke="#4f5a66" strokeWidth="3" />
          <path d="M60 27 q14 -14 26 -4 q-12 0 -26 8z" fill="#c4283c" />
          <rect x="57" y="54" width="6" height="18" rx="2" fill="#a7b0bb" stroke="#4f5a66" strokeWidth="1" />
        </g>
      );
    case "police":
      return (
        <g>
          <Body fill="#a8915a" />
          <path d="M60 104 V150" stroke="#6e5c30" strokeWidth="2" />
          {[116, 128, 140].map((y) => <circle key={y} cx="60" cy={y} r="2.2" fill={GOLD} />)}
          <path d="M22 122 h22 M76 122 h22" stroke="#6e5c30" strokeWidth="3" />
          <path d="M44 106 l16 10 l16 -10" stroke="#7a2a2a" strokeWidth="3" fill="none" />
          <Face />
          <path d="M36 60 q2 -22 24 -24 q22 2 24 24z" fill="#3a3f8a" />
          <rect x="33" y="56" width="54" height="8" rx="3" fill="#20245e" />
          <path d="M33 62 q27 8 54 0" stroke="#111" strokeWidth="3" fill="none" />
          <path d="M60 40 l5 4 v6 l-5 3 l-5 -3 v-6z" fill={GOLD} stroke={GOLD_D} strokeWidth="1" />
          <path d="M92 150 L106 96" stroke="#6b3d16" strokeWidth="5" strokeLinecap="round" />
          <path d="M104 100 l4 -10" stroke="#c9a04a" strokeWidth="5" strokeLinecap="round" />
        </g>
      );
    case "vidushakudu":
      return (
        <g>
          <path d="M8 150 C10 118 32 104 60 104 V150 Z" fill="#E08A1E" />
          <path d="M60 104 C88 104 110 118 112 150 H60 Z" fill="#1C8C8C" />
          <path d="M40 106 l6 10 l6 -10 l6 10 l6 -10 l6 10 l6 -10" stroke={GOLD} strokeWidth="3" fill="none" />
          <Face mustache={false} grin />
          <path d="M36 58 Q30 30 14 30 Q28 40 34 56z" fill="#1C8C8C" />
          <path d="M84 58 Q90 30 106 30 Q92 40 86 56z" fill="#E08A1E" />
          <path d="M40 58 Q50 18 60 14 Q70 18 80 58 Q60 50 40 58z" fill="#c33a5b" />
          <path d="M37 58 q23 -10 46 0" stroke={GOLD} strokeWidth="4" fill="none" />
          <circle cx="14" cy="30" r="4" fill={GOLD} /><circle cx="106" cy="30" r="4" fill={GOLD} /><circle cx="60" cy="13" r="4" fill={GOLD} />
          <circle cx="50" cy="78" r="3.5" fill="#e07a7a" opacity="0.6" /><circle cx="70" cy="78" r="3.5" fill="#e07a7a" opacity="0.6" />
        </g>
      );
    case "mantri":
      return (
        <g>
          <Body fill="#5B3A8C" trim={GOLD} />
          <path d="M60 106 V150" stroke={GOLD} strokeWidth="2" />
          <Face beard />
          <path d="M44 84 q16 18 32 0 v6 q-16 16 -32 0z" fill="#8a8a8a" opacity="0.55" />
          <path d="M36 62 q-2 -30 24 -30 q26 0 24 30 q-10 -8 -24 -8 q-14 0 -24 8z" fill="#6e48a8" />
          <path d="M37 52 q23 -14 46 0 M38 44 q22 -12 44 0" stroke="#3d2466" strokeWidth="2" fill="none" />
          <circle cx="60" cy="40" r="4" fill="#2fb07c" stroke={GOLD} strokeWidth="1.5" />
          <path d="M62 38 q8 -20 20 -24 q-6 10 -16 26z" fill="#f2e6c8" />
          <g transform="rotate(-18 86 132)"><rect x="72" y="124" width="30" height="16" rx="3" fill="#f2e6c8" stroke="#9a7a4a" strokeWidth="1.5" /><rect x="68" y="122" width="6" height="20" rx="3" fill="#d9c79c" /><rect x="100" y="122" width="6" height="20" rx="3" fill="#d9c79c" /></g>
        </g>
      );
    case "donga":
      return (
        <g>
          <Body fill="#2B2B33" />
          <path d="M26 150 Q30 96 60 92 Q90 96 94 150" fill="#1e1e26" />
          <Face mustache={false} grin />
          <path d="M60 30 Q30 30 28 70 Q28 100 40 108 Q36 80 42 64 Q50 46 60 46 Q70 46 78 64 Q84 80 80 108 Q92 100 92 70 Q90 30 60 30z" fill="#1e1e26" />
          <path d="M42 60 Q60 46 78 60 L78 64 Q60 54 42 64z" fill="#000" opacity="0.35" />
          <path d="M39 64 h42 v10 q-21 6 -42 0z" fill="#0b0b0f" />
          <ellipse cx="52.5" cy="69" rx="3.6" ry="3" fill="#fff" /><ellipse cx="67.5" cy="69" rx="3.6" ry="3" fill="#fff" />
          <circle cx="53.5" cy="69" r="1.8" fill="#111" /><circle cx="68.5" cy="69" r="1.8" fill="#111" />
          <path d="M84 120 q10 -6 14 4 q4 14 -8 18 q-12 -2 -10 -14z" fill="#8a6a3a" stroke={GOLD} strokeWidth="1.5" />
          <path d="M86 120 q6 -2 10 0" stroke={GOLD} strokeWidth="2" />
        </g>
      );
  }
}

/** Square-ish character portrait with its own coloured background. */
export function CharacterArt({ role, size = 120 }: { role: RoleId; size?: number }) {
  const id = useId().replace(/:/g, "");
  const c = ROLE_COLORS[role];
  return (
    <svg viewBox="0 0 120 150" width={size} height={(size * 150) / 120} role="img" aria-hidden="true" style={{ display: "block" }}>
      <defs>
        <radialGradient id={`bg${id}`} cx="50%" cy="38%" r="70%">
          <stop offset="0%" stopColor={c.glow} stopOpacity="0.55" />
          <stop offset="55%" stopColor={c.main} />
          <stop offset="100%" stopColor={c.dark} />
        </radialGradient>
      </defs>
      <rect width="120" height="150" fill={`url(#bg${id})`} />
      <path d="M10 150 V60 Q10 16 60 10 Q110 16 110 60 V150" fill="none" stroke={GOLD} strokeOpacity="0.35" strokeWidth="2" />
      <Portrait role={role} />
    </svg>
  );
}
