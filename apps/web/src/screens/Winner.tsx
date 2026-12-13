import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { standings, winners, type MatchState } from "@rrm/engine";
import { Avatar, Confetti, useT } from "../ui";
import { sfx } from "../sound";
import { store } from "../store";
import type { GameConfig } from "./Game";

export function Winner({ match, config, onAgain, onHome }: { match: MatchState; config: GameConfig; onAgain: () => void; onHome: () => void }) {
  const { d, f } = useT();
  const [toast, setToast] = useState("");
  const recorded = useRef(false);
  const byId = Object.fromEntries(config.players.map((p) => [p.id, p]));
  const human = config.mode === "local" ? null : config.players.find((p) => !p.bot) ?? null;
  const label = (id: string) => (human && id === human.id ? d.you : byId[id].name);
  const st = standings(match);
  const win = winners(match);
  const iWon = !!human && win.includes(human.id);
  const correct = match.history.filter((r) => r.correct).length;
  const escapes = match.history.length - correct;

  useEffect(() => {
    sfx.victory();
    if (!recorded.current && config.mode === "computer" && human) {
      recorded.current = true;
      store.addGame(match.totals[human.id], iWon);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function share() {
    sfx.tap();
    const text = f(d.shareText, { score: human ? match.totals[human.id].toLocaleString("en-IN") : match.totals[win[0]].toLocaleString("en-IN"), winner: win.map((w) => byId[w].name).join(", ") });
    try {
      if (navigator.share) await navigator.share({ text, url: location.href });
      else { await navigator.clipboard.writeText(text); setToast(d.shared); setTimeout(() => setToast(""), 2000); }
    } catch { /* user cancelled */ }
  }

  const medals = ["🥇", "🥈", "🥉"];
  return (
    <div className="screen">
      <Confetti />
      <div className="banner">{d.finalResult}</div>
      <motion.div initial={{ scale: .5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 140, damping: 12 }} style={{ textAlign: "center" }}>
        <svg viewBox="0 0 120 110" width="110" aria-hidden="true">
          <path d="M30 10 h60 v20 q0 30 -30 34 q-30 -4 -30 -34z" fill="#E2B84A" stroke="#8C6A17" strokeWidth="3" />
          <path d="M30 18 q-20 0 -18 14 q2 14 22 16 M90 18 q20 0 18 14 q-2 14 -22 16" fill="none" stroke="#8C6A17" strokeWidth="4" />
          <rect x="54" y="64" width="12" height="18" fill="#C9A13A" /><rect x="38" y="82" width="44" height="12" rx="3" fill="#E2B84A" stroke="#8C6A17" strokeWidth="2" />
          <path d="M60 18 l4 9 l10 1 l-7.5 6.5 l2.5 10 l-9 -5.5 l-9 5.5 l2.5 -10 l-7.5 -6.5 l10 -1z" fill="#fff6cf" />
        </svg>
        <div style={{ display: "flex", justifyContent: "center", gap: 12, marginTop: 6 }}>
          {win.map((w) => <Avatar key={w} name={byId[w].name} color={byId[w].color} size="lg" />)}
        </div>
        <h1 className="logo md" style={{ marginTop: 10 }}>{win.map(label).join(" & ")}</h1>
        <div className="sub-ribbon">{win.length > 1 ? d.jointWinners : d.winner}</div>
        {iWon && <p className="ivory-text" style={{ fontWeight: 700, marginBottom: 0 }}>{d.youWin}</p>}
      </motion.div>

      <div className="frame">
        <table className="score">
          <thead><tr><th>{d.rank}</th><th style={{ textAlign: "left" }}>{d.players}</th><th>{d.total}</th></tr></thead>
          <tbody>
            {st.map((s) => (
              <tr key={s.player} className={human && s.player === human.id ? "me" : ""}>
                <td>{medals[s.rank - 1] ?? s.rank}</td>
                <td><div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}><Avatar name={byId[s.player].name} color={byId[s.player].color} size="sm" />{label(s.player)}</div></td>
                <td><b>{s.total.toLocaleString("en-IN")}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3 style={{ marginTop: 14 }}>{d.stats}</h3>
        <div className="stats">
          <div><b>{match.history.length}</b><span className="muted">{d.rounds}</span></div>
          <div><b>{correct}</b><span className="muted">{d.correctGuesses}</span></div>
          <div><b>{escapes}</b><span className="muted">{d.escapes}</span></div>
        </div>
      </div>
      <button className="btn green" onClick={() => { sfx.tap(); onAgain(); }}>{d.playAgain}</button>
      <div className="row">
        <button className="btn ghost grow" onClick={share}>{d.share}</button>
        <button className="btn ghost grow" onClick={() => { sfx.tap(); onHome(); }}>{d.home}</button>
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
