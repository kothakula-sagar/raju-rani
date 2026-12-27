import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { standingsOf, winnersOf } from "@rrm/engine";
import { Confetti, useT } from "../ui";
import { PAvatar, useNames, type TPlayer } from "../game/Table";
import { sfx } from "../sound";
import { victorySoundForPlayer } from "../game/outcomeFeedback";

export interface MatchSummary {
  players: TPlayer[];
  meId: string | null;
  totals: Record<string, number>;
  history: { king: string; guesses: { correct: boolean }[] }[];
}

export function Winner({ summary, onAgain, onHome, onRecord, againLabel }: {
  summary: MatchSummary; onAgain?: () => void; onHome: () => void;
  onRecord?: (myScore: number, won: boolean) => void; againLabel?: string;
}) {
  const { d, f } = useT();
  const [toast, setToast] = useState("");
  const recorded = useRef(false);
  const played = useRef(false);
  const { players, meId, totals, history } = summary;
  const ids = players.map((p) => p.id);
  const { by, label } = useNames(players, meId);
  const st = standingsOf(ids, totals);
  const win = winnersOf(ids, totals);
  const iWon = !!meId && win.includes(meId);
  const right = history.reduce((s, h) => s + h.guesses.filter((g) => g.correct).length, 0);
  const wrong = history.reduce((s, h) => s + h.guesses.filter((g) => !g.correct).length, 0);
  const kings: Record<string, number> = {};
  history.forEach((h) => { kings[h.king] = (kings[h.king] ?? 0) + 1; });

  useEffect(() => {
    if (!played.current) { played.current = true; if (victorySoundForPlayer(win, meId)) sfx.victory(); }
    if (!recorded.current && onRecord && meId) { recorded.current = true; onRecord(totals[meId] ?? 0, iWon); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function share() {
    sfx.tap();
    const text = f(d.shareText, { score: (totals[meId ?? win[0]] ?? 0).toLocaleString("en-IN"), winner: win.map((w) => by[w].name).join(", ") });
    try {
      if (navigator.share) await navigator.share({ text, url: location.origin + location.pathname });
      else { await navigator.clipboard.writeText(text); setToast(d.shared); setTimeout(() => setToast(""), 2000); }
    } catch { /* cancelled */ }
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
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 12, marginTop: 6 }}>
          {win.map((w) => <PAvatar key={w} p={by[w]} size="lg" />)}
        </div>
        <h1 className="logo md" style={{ marginTop: 10 }}>{win.map(label).join(" & ")}</h1>
        <div className="sub-ribbon">{win.length > 1 ? d.jointWinners : d.winner}</div>
        {iWon && <p className="ivory-text" style={{ fontWeight: 700, marginBottom: 0 }}>{d.youWin}</p>}
      </motion.div>

      <div className="frame">
        <table className="score">
          <thead><tr><th>{d.rank}</th><th style={{ textAlign: "left" }}>{d.players}</th><th>👑</th><th>{d.total}</th></tr></thead>
          <tbody>
            {st.map((s) => (
              <tr key={s.player} className={meId === s.player ? "me" : ""}>
                <td>{medals[s.rank - 1] ?? s.rank}</td>
                <td><div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}><PAvatar p={by[s.player]} />{label(s.player)}</div></td>
                <td>{kings[s.player] ?? 0}</td>
                <td><b>{s.total.toLocaleString("en-IN")}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3 style={{ marginTop: 14 }}>{d.stats}</h3>
        <div className="stats">
          <div><b>{history.length}</b><span className="muted">{d.rounds}</span></div>
          <div><b>{right}</b><span className="muted">{d.rightGuesses}</span></div>
          <div><b>{wrong}</b><span className="muted">{d.wrongGuesses}</span></div>
        </div>
      </div>
      {onAgain && <button className="btn green" onClick={() => { sfx.tap(); onAgain(); }}>{againLabel ?? d.playAgain}</button>}
      <div className="row">
        <button className="btn ghost grow" onClick={share}>{d.share}</button>
        <button className="btn ghost grow" onClick={() => { sfx.tap(); onHome(); }}>{d.home}</button>
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
