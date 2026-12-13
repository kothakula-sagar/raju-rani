import { useState } from "react";
import { rolesFor, pointsPerRound, type Difficulty } from "@rrm/engine";
import { CharacterArt } from "../characters";
import { Seg, TopBar, useT } from "../ui";
import { AVATAR_COLORS, useStore } from "../store";
import { sfx } from "../sound";
import type { GameConfig, GamePlayer } from "./Game";

const BOT_NAMES = ["Suresh", "Anu", "Kiran", "Priya", "Ravi", "Meena"];

export function Setup({ mode, onStart, onBack }: { mode: "computer" | "local"; onStart: (c: GameConfig) => void; onBack: () => void }) {
  const { d, f } = useT();
  const { profile } = useStore();
  const [count, setCount] = useState(4);
  const [rounds, setRounds] = useState(10);
  const [timer, setTimer] = useState(20);
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [names, setNames] = useState<string[]>(() => [profile?.name ?? "", "", "", "", "", "", ""]);

  const nameFor = (i: number) => (names[i] || "").replace(/[<>]/g, "").trim().slice(0, 14) || f(d.playerN, { n: i + 1 });

  function start() {
    sfx.tap();
    let players: GamePlayer[];
    if (mode === "computer") {
      const me: GamePlayer = { id: "me", name: profile!.name, color: AVATAR_COLORS[profile!.color], bot: false };
      const others = AVATAR_COLORS.filter((_, i) => i !== profile!.color);
      players = [me, ...BOT_NAMES.slice(0, count - 1).map((nm, i) => ({ id: `bot${i}`, name: nm, color: others[i % others.length], bot: true }))];
    } else {
      const used = new Set<string>();
      players = Array.from({ length: count }, (_, i) => {
        let nm = nameFor(i);
        while (used.has(nm.toLowerCase())) nm += "*";
        used.add(nm.toLowerCase());
        return { id: `p${i}`, name: nm, color: AVATAR_COLORS[i % AVATAR_COLORS.length], bot: false };
      });
    }
    onStart({ mode, players, rounds, guessSeconds: timer, difficulty });
  }

  return (
    <div className="screen">
      <TopBar title={mode === "computer" ? d.playComputer : d.playLocal} onBack={onBack} />
      <div className="frame">
        <span className="field-label">{d.players}</span>
        <Seg label={d.players} value={count} onChange={setCount} options={[4, 5, 6, 7].map((v) => ({ v, label: String(v) }))} />
        <span className="field-label">{d.inPlay} · {f(d.perRound, { n: pointsPerRound(count).toLocaleString("en-IN") })}</span>
        <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 4 }}>
          {rolesFor(count).map((r, i, arr) => (
            <div key={r} style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <div style={{ flex: "0 0 54px", textAlign: "center", fontSize: 10.5, fontWeight: 600 }}>
                <div style={{ borderRadius: 8, overflow: "hidden", border: "2px solid var(--gold)" }}><CharacterArt role={r} size={50} /></div>
                {d.roles[r].name}
              </div>
              {i < arr.length - 1 && <span aria-hidden="true" style={{ color: "var(--maroon)", fontWeight: 700 }}>→</span>}
            </div>
          ))}
        </div>

        {mode === "local" && (
          <>
            <span className="field-label">{d.playerNames}</span>
            <div style={{ display: "grid", gap: 8 }}>
              {Array.from({ length: count }, (_, i) => (
                <input key={i} className="text" aria-label={f(d.playerN, { n: i + 1 })} placeholder={f(d.playerN, { n: i + 1 })} value={names[i]} maxLength={14}
                  onChange={(e) => setNames((ns) => ns.map((x, j) => (j === i ? e.target.value : x)))} />
              ))}
            </div>
          </>
        )}

        <span className="field-label">{d.rounds}</span>
        <Seg label={d.rounds} value={rounds} onChange={setRounds} options={[5, 10, 15, 20, 30].map((v) => ({ v, label: String(v) }))} />
        <span className="field-label">{d.guessTimer}</span>
        <Seg label={d.guessTimer} value={timer} onChange={setTimer} options={[10, 15, 20, 30, 60].map((v) => ({ v, label: f(d.seconds, { n: v }) }))} />

        {mode === "computer" && (
          <>
            <span className="field-label">{d.difficulty}</span>
            <Seg<Difficulty> label={d.difficulty} value={difficulty} onChange={setDifficulty}
              options={[{ v: "easy", label: d.easy }, { v: "medium", label: d.medium }, { v: "hard", label: d.hard }]} />
            <p className="muted" style={{ margin: "8px 0 0" }}>{d.difficultyNote}</p>
          </>
        )}
      </div>
      <button className="btn green" onClick={start}>{d.startGame}</button>
    </div>
  );
}
