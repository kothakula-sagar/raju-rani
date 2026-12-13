import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ROLE_ORDER, ROLES, type RoleId } from "@rrm/engine";
import { CharacterArt } from "../characters";
import { TopBar, useT, rolePointsText, BigCard } from "../ui";
import { TELUGU_NAMES } from "../i18n";
import { sfx } from "../sound";

const STEP_ART: RoleId[] = ["donga", "raju", "mantri", "mantri", "rani", "raju"];

export function HowToPlay({ onBack, onPractice }: { onBack: () => void; onPractice: () => void }) {
  const { d } = useT();
  const [i, setI] = useState(0);
  const steps = d.tutorial;
  const last = i === steps.length - 1;
  return (
    <div className="screen">
      <TopBar title={d.howToPlay} onBack={onBack} />
      <AnimatePresence mode="wait">
        <motion.div key={i} initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }} transition={{ duration: .25 }}
          style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ width: 180, margin: "0 auto" }}><BigCard role={STEP_ART[i]} /></div>
          <div className="frame" style={{ textAlign: "center" }} aria-live="polite">
            <h3>{i + 1}. {steps[i].title}</h3>
            <p style={{ margin: 0 }}>{steps[i].body}</p>
          </div>
        </motion.div>
      </AnimatePresence>
      <div className="dots" aria-hidden="true">{steps.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
      <div className="row">
        <button className="btn ghost grow" disabled={i === 0} onClick={() => { sfx.tap(); setI(i - 1); }}>‹ {d.back}</button>
        {!last && <button className="btn grow" onClick={() => { sfx.tap(); setI(i + 1); }}>{d.continue} ›</button>}
      </div>
      {last && <button className="btn green" onClick={() => { sfx.tap(); onPractice(); }}>{d.tryPractice}</button>}
    </div>
  );
}

export function Characters({ onBack }: { onBack: () => void }) {
  const { d } = useT();
  return (
    <div className="screen">
      <TopBar title={d.characters} onBack={onBack} />
      {ROLE_ORDER.map((r) => (
        <div key={r} className="frame" style={{ display: "flex", gap: 12, alignItems: "center", padding: 12 }}>
          <div style={{ flex: "0 0 80px", borderRadius: 10, overflow: "hidden", border: "2px solid var(--gold)" }}><CharacterArt role={r} size={80} /></div>
          <div>
            <div style={{ fontFamily: "var(--font-head)", fontWeight: 700, color: "var(--maroon)", fontSize: 18 }}>{d.roles[r].name} <span style={{ fontFamily: "Noto Sans Telugu", fontSize: 15 }}>· {TELUGU_NAMES[r]}</span></div>
            <div className="muted" style={{ fontWeight: 600 }}>{d.roles[r].title} · {ROLES[r].publicReveal ? "👁" : "🔒"} {rolePointsText(r, d)}</div>
            <p style={{ margin: "4px 0 0", fontSize: 14 }}>{d.roles[r].line}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
