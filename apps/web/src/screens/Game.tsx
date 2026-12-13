import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  newMatch, newDeal, pickCard, autoAssign, assignmentOf, suspects, applyRound, currentRound, isFinished,
  standings, botPickCard, botGuess, botThinkMs, playerWithRole,
  type Deal, type MatchState, type RoundRecord, type Difficulty, type RoleId,
} from "@rrm/engine";
import { TopBar, PlayingCard, BigCard, Avatar, TimerRing, useT, rolePointsText, RoleName } from "../ui";
import { sfx, buzz } from "../sound";
import { useStore } from "../store";

export interface GamePlayer { id: string; name: string; color: string; bot: boolean; }
export interface GameConfig {
  mode: "computer" | "local" | "practice";
  players: GamePlayer[];
  rounds: number;
  guessSeconds: number;
  difficulty: Difficulty;
}

type Phase = "intro" | "shuffle" | "pick" | "handoff" | "localPick" | "localCard" | "allPicked" | "reveal" | "announce" | "guess" | "outcome" | "scores";

const PICK_SECONDS = 15;
const NEXT_SECONDS = 5;

export function Game({ config, onExit, onFinish }: { config: GameConfig; onExit: () => void; onFinish: (m: MatchState) => void }) {
  const { d, f } = useT();
  const { settings } = useStore();
  const fast = settings.reducedMotion;
  const P = config.players;
  const n = P.length;
  const ids = useMemo(() => P.map((p) => p.id), [P]);
  const byId = useMemo(() => Object.fromEntries(P.map((p) => [p.id, p])), [P]);
  const local = config.mode === "local";
  const practice = config.mode === "practice";
  const human = local ? null : P.find((p) => !p.bot)!;

  const [match, setMatch] = useState<MatchState>(() => newMatch(ids, config.rounds));
  const [deal, setDeal] = useState<Deal>(() => newDeal(n));
  const [phase, setPhase] = useState<Phase>("intro");
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [localIdx, setLocalIdx] = useState(0);
  const [announceStep, setAnnounceStep] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [last, setLast] = useState<RoundRecord | null>(null);
  const [notice, setNotice] = useState("");
  const [confirmQuit, setConfirmQuit] = useState(false);

  const round = currentRound(match);
  const allPicked = Object.keys(deal.picks).length === n;
  const assignment = useMemo(() => (allPicked ? assignmentOf(deal) : null), [deal, allPicked]);

  // refs so timers always see fresh values
  const matchRef = useRef(match); matchRef.current = match;
  const assignRef = useRef(assignment); assignRef.current = assignment;
  const lockedRef = useRef(false);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clearTimers, []);

  const left = Math.ceil((deadline - now) / 1000);
  const startDeadline = (ms: number) => { const t = Date.now(); setNow(t); setDeadline(t + ms); };
  const mantriId = assignment ? playerWithRole(assignment, "mantri") : null;
  const rajuId = assignment ? playerWithRole(assignment, "raju") : null;
  const myCardIndex = human ? Number(Object.keys(deal.picks).find((k) => deal.picks[Number(k)] === human.id) ?? -1) : -1;
  const localPlayer = P[localIdx];
  const localCardIndex = Number(Object.keys(deal.picks).find((k) => deal.picks[Number(k)] === localPlayer?.id) ?? -1);

  /* ------------ round lifecycle ------------ */
  function lockGuess(guess: string | null) {
    if (lockedRef.current || !assignRef.current) return;
    lockedRef.current = true;
    const m = applyRound(matchRef.current, currentRound(matchRef.current), assignRef.current, guess);
    const rec = m.history[m.history.length - 1];
    setMatch(m); setLast(rec);
    if (rec.correct) sfx.success(); else sfx.fail();
    buzz(rec.correct ? 30 : 60);
    setPhase("outcome");
  }

  const advancingRef = useRef(false);
  function nextRound() {
    if (advancingRef.current) return;
    advancingRef.current = true;
    clearTimers();
    if (isFinished(matchRef.current)) { onFinish(matchRef.current); return; }
    lockedRef.current = false;
    setDeal(newDeal(n)); setSel(null); setLast(null); setAnnounceStep(0); setNotice(""); setLocalIdx(0);
    setPhase("shuffle");
  }

  useEffect(() => {
    clearTimers();
    switch (phase) {
      case "intro":
        later(() => setPhase("shuffle"), fast ? 900 : 2200);
        break;
      case "shuffle":
        advancingRef.current = false;
        sfx.shuffle();
        later(() => {
          if (local) { setLocalIdx(0); setPhase("handoff"); }
          else { startDeadline(PICK_SECONDS * 1000); setPhase("pick"); }
        }, fast ? 500 : 1700);
        break;
      case "pick": {
        P.filter((p) => p.bot).forEach((b, i) => {
          later(() => setDeal((dl) => (Object.values(dl.picks).includes(b.id) ? dl : pickCard(dl, botPickCard(dl), b.id))), 900 + i * 450 + Math.random() * 1400);
        });
        break;
      }
      case "announce":
        sfx.announce();
        later(() => { setAnnounceStep(1); sfx.flip(); }, fast ? 1600 : 3400);
        later(() => startGuess(), fast ? 3000 : 6200);
        break;
      case "guess":
        if (mantriId && byId[mantriId].bot) {
          const think = botThinkMs(config.difficulty);
          const g = botGuess(suspects(assignment!));
          later(() => { setSel(g); sfx.select(); }, think);
          later(() => lockGuess(g), think + 1000);
        }
        break;
      case "outcome":
        later(() => { startDeadline(NEXT_SECONDS * 1000); setPhase("scores"); }, fast ? 1600 : 3200);
        break;
    }
    return clearTimers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, round]);

  function startGuess() {
    clearTimers();
    startDeadline(config.guessSeconds * 1000);
    setPhase("guess");
  }

  // clock
  useEffect(() => {
    if (!["pick", "localPick", "guess", "scores"].includes(phase)) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [phase]);

  // countdown ticks in the last 5 seconds
  const lastTick = useRef(-1);
  useEffect(() => {
    if (["pick", "localPick", "guess"].includes(phase) && left <= 5 && left > 0 && left !== lastTick.current) { lastTick.current = left; sfx.tick(); }
  }, [left, phase]);

  // deadlines
  useEffect(() => {
    if (now < deadline) return;
    if (phase === "pick" && !allPicked) {
      if (human && myCardIndex < 0) setNotice(d.autoPicked);
      setDeal((dl) => autoAssign(dl, ids));
    } else if (phase === "localPick" && localCardIndex < 0) {
      setNotice(d.autoPicked);
      setDeal((dl) => autoAssign(dl, [localPlayer.id]));
      sfx.flip();
      setPhase("localCard");
    } else if (phase === "guess" && !lockedRef.current) {
      lockGuess(null);
    } else if (phase === "scores") {
      nextRound();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  // everyone picked (vs computer)
  useEffect(() => {
    if (phase === "pick" && allPicked) later(() => { sfx.flip(); setPhase("reveal"); }, 700);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, allPicked]);

  /* ------------ handlers ------------ */
  function humanPick(i: number) {
    if (!human || myCardIndex >= 0 || deal.picks[i] !== undefined) return;
    sfx.select();
    setDeal((dl) => (dl.picks[i] !== undefined || Object.values(dl.picks).includes(human.id) ? dl : pickCard(dl, i, human.id)));
  }
  function localPick(i: number) {
    if (localCardIndex >= 0 || deal.picks[i] !== undefined) return;
    sfx.select();
    setDeal((dl) => pickCard(dl, i, localPlayer.id));
    later(() => { sfx.flip(); setPhase("localCard"); }, 450);
  }
  function localNext() {
    setNotice("");
    if (localIdx + 1 < n) { setLocalIdx(localIdx + 1); setPhase("handoff"); }
    else setPhase("allPicked");
  }

  /* ------------ pieces ------------ */
  const label = (id: string) => (human && id === human.id ? d.you : byId[id].name);

  function knownRole(id: string): RoleId | null {
    if (!assignment) return null;
    if (phase === "outcome" || phase === "scores") return assignment[id];
    if (phase === "announce" || phase === "guess") {
      if (id === rajuId) return "raju";
      if (id === mantriId && (announceStep >= 1 || phase === "guess")) return "mantri";
    }
    if (human && id === human.id && ["reveal", "announce", "guess"].includes(phase)) return assignment[id];
    return null;
  }

  const renderCourt = (pickable?: boolean) => {
    const sus = assignment ? suspects(assignment) : [];
    return (
      <div className="court">
        {P.map((p) => {
          const role = knownRole(p.id);
          const canPick = pickable && sus.includes(p.id) && p.id !== mantriId;
          const total = match.totals[p.id];
          return (
            <button
              key={p.id}
              className={`seat ${canPick ? "pickable" : ""} ${sel === p.id ? "selected" : ""} ${pickable && !canPick ? "dim" : ""}`}
              onClick={canPick ? () => { sfx.select(); setSel(p.id); } : undefined}
              disabled={!canPick}
              aria-pressed={canPick ? sel === p.id : undefined}
            >
              {human && p.id === human.id && <span className="tag">{d.you}</span>}
              <Avatar name={p.name} color={p.color} size="sm" />
              <span className="nm">{p.name}</span>
              <span className="role">{role ? d.roles[role].name : "?"}</span>
              <span className="tot">{total.toLocaleString("en-IN")}</span>
            </button>
          );
        })}
      </div>
    );
  };

  const cardW = n <= 4 ? 76 : 72;
  const renderCards = (onPick: (i: number) => void, mine: number) => (
    <div className="card-grid" style={{ gridTemplateColumns: `repeat(${Math.min(4, n)}, ${cardW}px)` }}>
      {deal.cards.map((_, i) => {
        const owner = deal.picks[i];
        return (
          <motion.div key={`${round}-${i}`} initial={fast ? false : { y: -40, opacity: 0, rotate: (i % 2 ? 8 : -8) }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ delay: i * 0.06 }}>
            <PlayingCard
              width={cardW}
              taken={owner !== undefined && i !== mine}
              owner={owner !== undefined ? label(owner) : undefined}
              onClick={owner === undefined && mine < 0 ? () => onPick(i) : undefined}
              label={owner === undefined ? `${d.pickCard} ${i + 1}` : `${label(owner)}`}
            />
          </motion.div>
        );
      })}
    </div>
  );

  const hint = (text: string) => (practice ? <div className="hint" role="note">{text}</div> : null);

  /* ------------ screens ------------ */
  let body: React.ReactNode = null;

  if (phase === "intro") {
    body = (
      <div className="screen center" style={{ paddingTop: 0 }}>
        <motion.div initial={{ scale: .7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: .6 }}>
          <div className="banner">{f(d.round, { r: 1, n: config.rounds })}</div>
        </motion.div>
        <div className="court" style={{ width: "100%" }}>
          {P.map((p, i) => (
            <motion.div key={p.id} className="seat" initial={fast ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .3 + i * .15 }}>
              <Avatar name={p.name} color={p.color} size="sm" /><span className="nm">{p.name}</span>
              <span className="tot">{p.bot ? d.bot : human && p.id === human.id ? d.you : ""}</span>
            </motion.div>
          ))}
        </div>
        <p className="on-bg-muted">{f(d.guessTimer)} · {f(d.seconds, { n: config.guessSeconds })}</p>
      </div>
    );
  } else if (phase === "shuffle") {
    body = (
      <div className="center" style={{ display: "flex", flexDirection: "column", gap: 20, paddingTop: 40 }}>
        <div style={{ position: "relative", height: 170, width: "100%" }}>
          {Array.from({ length: n }, (_, i) => (
            <motion.div key={i} style={{ position: "absolute", left: "50%", top: 0, marginLeft: -40 }}
              animate={fast ? {} : { x: [0, (i - (n - 1) / 2) * 46, -(i - (n - 1) / 2) * 30, 0], rotate: [0, (i - 3) * 9, -(i - 3) * 6, 0] }}
              transition={{ duration: 1.5, ease: "easeInOut" }}>
              <PlayingCard width={80} />
            </motion.div>
          ))}
        </div>
        <p className="on-bg-muted" aria-live="polite">{d.shuffling}</p>
      </div>
    );
  } else if (phase === "pick") {
    body = (
      <>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="banner small">{d.pickCard}</div>
          <TimerRing total={PICK_SECONDS} left={left} />
        </div>
        <p className="on-bg-muted" style={{ margin: 0, textAlign: "center" }}>{myCardIndex >= 0 ? d.waitingPicks : d.pickHint}</p>
        {hint(d.hintPick)}
        <div style={{ paddingBottom: 12 }}>{renderCards(humanPick, myCardIndex)}</div>
        {notice && <p className="on-bg-muted" role="status">{notice}</p>}
      </>
    );
  } else if (phase === "reveal" && assignment && human) {
    const role = assignment[human.id];
    body = (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="banner">{d.yourCard}</div>
        {notice && <p className="on-bg-muted" role="status" style={{ textAlign: "center", margin: 0 }}>{notice}</p>}
        <motion.div initial={fast ? false : { rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ duration: .6 }}>
          <BigCard role={role} />
        </motion.div>
        <div className="frame" style={{ textAlign: "center" }}>
          <h3>{d.roles[role].title}</h3>
          <p style={{ margin: "0 0 6px" }}>{d.roles[role].line}</p>
          <p className="muted" style={{ margin: 0 }}>{rolePointsText(role, d)} · {d.keepSecret}</p>
        </div>
        {hint(d.hintReveal)}
        <button className="btn green" onClick={() => { sfx.tap(); setPhase("announce"); }}>{d.ok}</button>
      </div>
    );
  } else if (phase === "handoff") {
    body = (
      <div className="screen center" style={{ paddingTop: 0, minHeight: "70dvh" }}>
        <p className="on-bg-muted" style={{ margin: 0 }}>{d.passTo}</p>
        <Avatar name={localPlayer.name} color={localPlayer.color} size="lg" />
        <h2 className="logo md">{localPlayer.name}</h2>
        <p className="on-bg-muted">{f(d.passHint, { name: localPlayer.name })}</p>
        <button className="btn" onClick={() => { sfx.tap(); setNotice(""); startDeadline(PICK_SECONDS * 1000); setPhase("localPick"); }}>
          {f(d.iAm, { name: localPlayer.name })}
        </button>
        <div className="dots" aria-hidden="true">{P.map((p, i) => <i key={p.id} className={i <= localIdx ? "on" : ""} />)}</div>
      </div>
    );
  } else if (phase === "localPick") {
    body = (
      <>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="banner small">{f(d.pickYourCard, { name: localPlayer.name })}</div>
          <TimerRing total={PICK_SECONDS} left={left} />
        </div>
        <div style={{ paddingBottom: 12 }}>{renderCards(localPick, localCardIndex)}</div>
      </>
    );
  } else if (phase === "localCard" && localCardIndex >= 0) {
    const role = deal.cards[localCardIndex];
    body = (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="banner">{localPlayer.name} · {d.yourCard}</div>
        {notice && <p className="on-bg-muted" role="status" style={{ textAlign: "center", margin: 0 }}>{notice}</p>}
        <motion.div initial={fast ? false : { rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ duration: .6 }}>
          <BigCard role={role} />
        </motion.div>
        <div className="frame" style={{ textAlign: "center" }}>
          <h3>{d.roles[role].title}</h3>
          <p style={{ margin: "0 0 6px" }}>{d.roles[role].line}</p>
          <p className="muted" style={{ margin: 0 }}>{rolePointsText(role, d)} · {d.keepSecret}</p>
        </div>
        <button className="btn maroon" onClick={() => { sfx.tap(); localNext(); }}>{d.hideAndPass}</button>
      </div>
    );
  } else if (phase === "allPicked") {
    body = (
      <div className="screen center" style={{ paddingTop: 0, minHeight: "70dvh" }}>
        <div className="banner green">✓</div>
        <p className="on-bg-muted" style={{ fontSize: 17 }}>{d.allPicked}</p>
        <button className="btn" onClick={() => { sfx.tap(); setPhase("announce"); }}>{d.showCourt}</button>
      </div>
    );
  } else if ((phase === "announce" || phase === "guess") && assignment && rajuId && mantriId) {
    const mantriHuman = local || (human && mantriId === human.id);
    const sus = suspects(assignment);
    body = (
      <>
        {phase === "announce" ? (
          <div className="spotlight" style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "center" }}>
            <div className="banner">{d.announcement}</div>
            <AnimatePresence mode="wait">
              {announceStep === 0 ? (
                <motion.div key="raju" initial={fast ? false : { scale: .6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, scale: .9 }} transition={{ duration: .5 }} style={{ textAlign: "center" }}>
                  <div style={{ width: 170, margin: "0 auto" }}><BigCard role="raju" /></div>
                  <h2 className="logo md" style={{ fontSize: 22, marginTop: 10 }}>{human && rajuId === human.id ? d.youAreRaju : f(d.isRaju, { name: byId[rajuId].name })}</h2>
                  <div className="frame" style={{ marginTop: 10 }}>
                    <p style={{ margin: 0, fontFamily: "Noto Sans Telugu, sans-serif", fontWeight: 600, fontSize: 17 }}>“{d.rajuSays}”</p>
                    <p className="muted" style={{ margin: "6px 0 0" }}>{d.rajuSaysTr}</p>
                  </div>
                </motion.div>
              ) : (
                <motion.div key="mantri" initial={fast ? false : { rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ duration: .5 }} style={{ textAlign: "center" }}>
                  <div style={{ width: 170, margin: "0 auto" }}><BigCard role="mantri" /></div>
                  <h2 className="logo md" style={{ fontSize: 22, marginTop: 10 }}>{human && mantriId === human.id ? d.youAreMantri : f(d.isMantri, { name: byId[mantriId].name })}</h2>
                </motion.div>
              )}
            </AnimatePresence>
            {hint(d.hintAnnounce)}
            <button className="btn ghost small" onClick={() => { sfx.tap(); if (announceStep === 0) setAnnounceStep(1); else startGuess(); }}>{d.continue} ›</button>
          </div>
        ) : (
          <>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <div className="banner small">{d.guessTitle}</div>
              <TimerRing total={config.guessSeconds} left={left} />
            </div>
            <p className="ivory-text" style={{ margin: 0, textAlign: "center", fontWeight: 600 }} aria-live="polite">
              {local ? f(d.guessLocal, { name: byId[mantriId].name }) : mantriHuman ? d.guessYou : f(d.guessOther, { name: byId[mantriId].name })}
            </p>
            {hint(mantriHuman ? d.hintGuessYou : d.hintGuessOther)}
            {mantriHuman ? (
              <div className="frame">
                <div className="suspects" role="radiogroup" aria-label={d.guessTitle}>
                  {sus.map((id) => (
                    <button key={id} className="suspect" role="radio" aria-checked={sel === id} aria-pressed={sel === id} onClick={() => { sfx.select(); setSel(id); }}>
                      <Avatar name={byId[id].name} color={byId[id].color} size="sm" />
                      <span>{label(id)}</span>
                      <span className="radio" aria-hidden="true" />
                    </button>
                  ))}
                </div>
                <div style={{ marginTop: 14 }}>
                  <button className="btn green" disabled={!sel} onClick={() => { if (sel) { sfx.tap(); lockGuess(sel); } }}>{sel ? d.confirmGuess : d.selectFirst}</button>
                </div>
              </div>
            ) : (
              renderCourt()
            )}
          </>
        )}
        {phase === "announce" && renderCourt()}
      </>
    );
  } else if (phase === "outcome" && last && assignment) {
    const ok = last.correct;
    body = (
      <div className={`result-flash ${ok ? "ok" : "bad"}`} role="status">
        <div className={`banner ${ok ? "green" : ""}`}>{ok ? "✓" : "✗"}</div>
        <h2>{last.guess === null ? d.timeout : ok ? d.caught : d.escaped}</h2>
        {last.guess !== null && <p className="ivory-text" style={{ margin: "0 0 4px" }}>{f(d.accused, { mantri: label(last.mantri), who: label(last.guess) })}</p>}
        <p className="on-bg-muted" style={{ margin: 0 }}>{f(d.theDongaWas, { name: label(last.donga) })}</p>
        <div style={{ position: "relative", width: 150, margin: "18px auto 0", height: 230 }}>
          <motion.div
            initial={{ x: 0, opacity: 1 }}
            animate={ok || fast ? { x: 0 } : { x: [0, 0, 220], opacity: [1, 1, 0] }}
            transition={{ duration: 1.8, times: [0, .4, 1] }}
          >
            <BigCard role="donga" />
          </motion.div>
          {ok && (
            <motion.svg viewBox="0 0 150 200" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
              initial={fast ? false : { y: -230 }} animate={{ y: 0 }} transition={{ type: "spring", stiffness: 120, damping: 14, delay: .3 }} aria-hidden="true">
              <rect x="2" y="2" width="146" height="8" rx="3" fill="#3b3b42" />
              {[18, 44, 70, 96, 122].map((x) => <rect key={x} x={x} y="6" width="8" height="194" rx="3" fill="#4a4a52" stroke="#222" />)}
            </motion.svg>
          )}
        </div>
      </div>
    );
  } else if (phase === "scores" && last) {
    const st = standings(match);
    const rankOf = Object.fromEntries(st.map((s) => [s.player, s.rank]));
    const order = [...P].sort((a, b) => rankOf[a.id] - rankOf[b.id]);
    const finished = isFinished(match);
    body = (
      <>
        <div className="banner">{d.roundResult}</div>
        <div className="card-grid" style={{ gridTemplateColumns: `repeat(${Math.min(4, n)}, 72px)` }}>
          {P.map((p) => (
            <div key={p.id} style={{ textAlign: "center" }}>
              <PlayingCard width={72} role={last.assignment[p.id]} flipped owner={label(p.id)} label={`${label(p.id)}: ${d.roles[last.assignment[p.id]].name}`} />
            </div>
          ))}
        </div>
        <div className="frame" style={{ paddingTop: 12, marginTop: 6 }}>
          <p className="muted" style={{ textAlign: "center", margin: "0 0 8px" }}>
            {last.guess === null ? d.timeout : last.correct ? d.caught : d.escaped} · {f(d.theDongaWas, { name: label(last.donga) })}
          </p>
          <table className="score">
            <thead><tr><th>{d.rank}</th><th style={{ textAlign: "left" }}>{d.players}</th><th>{d.prev}</th><th>{d.pts}</th><th>{d.total}</th></tr></thead>
            <tbody>
              {order.map((p) => (
                <tr key={p.id} className={human && p.id === human.id ? "me" : ""}>
                  <td>{rankOf[p.id]}</td>
                  <td><div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}><Avatar name={p.name} color={p.color} size="sm" />{label(p.id)}</div></td>
                  <td>{last.totalsBefore[p.id].toLocaleString("en-IN")}</td>
                  <td className={last.points[p.id] ? "plus" : "zero"}>+{last.points[p.id]}</td>
                  <td><b>{last.totalsAfter[p.id].toLocaleString("en-IN")}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {hint(d.hintResult)}
        <button className="btn green" onClick={() => { sfx.tap(); nextRound(); }}>
          {finished ? d.seeWinner : d.nextRound} · {Math.max(0, left)}
        </button>
        <p className="on-bg-muted" style={{ textAlign: "center", margin: 0 }} aria-live="polite">{finished ? "" : f(d.nextRoundIn, { n: Math.max(0, left) })}</p>
      </>
    );
  }

  return (
    <div className="screen">
      <TopBar
        title={phase === "intro" ? (practice ? d.practice : d.newGame) : f(d.round, { r: Math.min(round, config.rounds), n: config.rounds })}
        onBack={() => setConfirmQuit(true)}
      />
      {confirmQuit && (
        <div className="frame" role="alertdialog" aria-label={d.quit}>
          <p style={{ margin: "0 0 12px", textAlign: "center", fontWeight: 600 }}>{d.quitConfirm}</p>
          <div className="row">
            <button className="btn maroon small grow" onClick={() => { clearTimers(); onExit(); }}>{d.quit}</button>
            <button className="btn small grow" onClick={() => setConfirmQuit(false)}>{d.continue}</button>
          </div>
        </div>
      )}
      {body}
    </div>
  );
}

export { RoleName };
