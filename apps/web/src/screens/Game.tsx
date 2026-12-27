import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  newMatch, newDeal, pickCard, autoAssign, assignmentOf, applyRound, currentRound, isFinished,
  startRound, makeGuess, finderOf, targetOf, eligible, botPickCard, botGuess, botThinkMs, holderOf,
  type Deal, type MatchState, type Difficulty, type RoundState, type Assignment,
} from "@rrm/engine";
import { TopBar, PlayingCard, Avatar, TimerRing, useT } from "../ui";
import { Seats, PickGrid, MyCard, Announcement, DongaAnnouncement, ChainHeader, GuessPanel, EventFlash, RoundEnd, useNames, type ChainEvent, type TPlayer } from "../game/Table";
import { sfx, buzz, useCountdownSound } from "../sound";
import { describeGuess } from "../game/describe";
import { guessSoundForPlayer } from "../game/outcomeFeedback";
import { DONGA_ANNOUNCE_MS } from "../game/roundAnnouncement";
import { useStore } from "../store";

export interface GamePlayer extends TPlayer { bot: boolean; }
export interface GameConfig {
  mode: "computer" | "local" | "practice";
  players: GamePlayer[];
  rounds: number;
  guessSeconds: number;
  difficulty: Difficulty;
}

type Phase = "intro" | "shuffle" | "pick" | "handoff" | "localPick" | "localCard" | "allPicked" | "reveal" | "announce" | "chain" | "flash" | "donga" | "roundEnd";

const PICK_SECONDS = 15;
const NEXT_SECONDS = 4;
const ANNOUNCE_MS = 3000;
const FLASH_MS = 2300;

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
  const meId = local ? null : P.find((p) => !p.bot)!.id;
  const { label } = useNames(P, meId);

  const [match, setMatch] = useState<MatchState>(() => newMatch(ids, config.rounds));
  const [deal, setDeal] = useState<Deal>(() => newDeal(n));
  const [phase, setPhase] = useState<Phase>("intro");
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [localIdx, setLocalIdx] = useState(0);
  const [rs, setRs] = useState<RoundState | null>(null);
  const [initial, setInitial] = useState<Assignment | null>(null);
  const [accused, setAccused] = useState<string[]>([]);
  const [events, setEvents] = useState<ChainEvent[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [confirmQuit, setConfirmQuit] = useState(false);

  const round = currentRound(match);
  const allPicked = Object.keys(deal.picks).length === n;
  const left = Math.ceil((deadline - now) / 1000);

  const refs = useRef({ match, rs, accused, initial, events });
  refs.current = { match, rs, accused, initial, events };
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clearTimers, []);
  const startDeadline = (ms: number) => { const t = Date.now(); setNow(t); setDeadline(t + ms); };

  const myCardIndex = meId ? Number(Object.keys(deal.picks).find((k) => deal.picks[Number(k)] === meId) ?? -1) : -1;
  const localPlayer = P[localIdx];
  const localCardIndex = Number(Object.keys(deal.picks).find((k) => deal.picks[Number(k)] === localPlayer?.id) ?? -1);
  const finder = rs && !rs.done ? finderOf(rs) : null;

  /* ---------- round flow ---------- */
  function beginChain(a: Assignment) {
    const s = startRound(a);
    setInitial(a); setRs(s); setAccused([]);
  }

  function startGuessTimer() {
    setSel(null);
    startDeadline(config.guessSeconds * 1000);
    setPhase("chain");
  }

  const guessingRef = useRef(false);
  function doGuess(acc: string, random = false) {
    const { rs: cur, accused: list } = refs.current;
    if (!cur || cur.done || guessingRef.current) return;
    guessingRef.current = true;
    clearTimers();
    const next = makeGuess(cur, acc);
    const evs = describeGuess(cur, next, random);
    const newList = [...list, acc];
    refs.current = { ...refs.current, rs: next, accused: newList, events: evs };
    setRs(next); setAccused(newList); setEvents(evs); setSel(acc);
    const sound = guessSoundForPlayer(evs[0], meId);
    if (sound === "success") sfx.success();
    else if (sound === "fail") { sfx.fail(); sfx.swipe(.25); }
    buzz(evs[0].kind === "found" ? 25 : 60);
    setPhase("flash");
  }

  const advancingRef = useRef(false);
  function nextRound() {
    if (advancingRef.current) return;
    advancingRef.current = true;
    clearTimers();
    if (isFinished(refs.current.match)) { onFinish(refs.current.match); return; }
    setDeal(newDeal(n)); setSel(null); setRs(null); setInitial(null); setAccused([]); setEvents([]); setNotice(""); setLocalIdx(0);
    setPhase("shuffle");
  }

  useEffect(() => {
    clearTimers();
    switch (phase) {
      case "intro": later(() => setPhase("shuffle"), fast ? 900 : 2000); break;
      case "shuffle":
        advancingRef.current = false;
        sfx.shuffle();
        later(() => {
          if (local) { setLocalIdx(0); setPhase("handoff"); }
          else { startDeadline(PICK_SECONDS * 1000); setPhase("pick"); }
        }, fast ? 500 : 1600);
        break;
      case "pick":
        P.filter((p) => p.bot).forEach((b, i) => {
          later(() => setDeal((dl) => (Object.values(dl.picks).includes(b.id) ? dl : pickCard(dl, botPickCard(dl), b.id))), 900 + i * 400 + Math.random() * 1300);
        });
        break;
      case "announce":
        sfx.announce();
        later(() => startGuessTimer(), fast ? 1500 : ANNOUNCE_MS);
        break;
      case "flash": {
        const evs = refs.current.events;
        later(() => {
          guessingRef.current = false;
          const cur = refs.current.rs!;
          if (cur.done) setPhase("donga");
          else startGuessTimer();
        }, fast ? 1200 : FLASH_MS + (evs.length > 1 ? 1200 : 0));
        break;
      }
      case "donga":
        sfx.donga();
        later(() => {
          const m = applyRound(refs.current.match, currentRound(refs.current.match), refs.current.initial!, refs.current.accused);
          setMatch(m);
          startDeadline(NEXT_SECONDS * 1000);
          setPhase("roundEnd");
        }, DONGA_ANNOUNCE_MS);
        break;
      case "chain": {
        const s = refs.current.rs;
        if (s && !s.done && byId[finderOf(s)].bot) {
          const think = botThinkMs(config.difficulty);
          const g = botGuess(s);
          later(() => { setSel(g); sfx.select(); }, think);
          later(() => doGuess(g), think + 800);
        }
        break;
      }
    }
    return clearTimers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, round]);

  // clock
  useEffect(() => {
    if (!["pick", "localPick", "chain", "roundEnd"].includes(phase)) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [phase]);

  useCountdownSound(["pick", "localPick", "chain", "roundEnd"].includes(phase), left, `${phase}-${deadline}`, phase === "roundEnd");
  useEffect(() => { window.scrollTo(0, 0); }, [phase, round]);

  // deadlines
  useEffect(() => {
    if (now < deadline) return;
    if (phase === "pick" && !allPicked) {
      if (meId && myCardIndex < 0) setNotice(d.autoPicked);
      setDeal((dl) => autoAssign(dl, ids));
    } else if (phase === "localPick" && localCardIndex < 0) {
      setNotice(d.autoPicked);
      setDeal((dl) => autoAssign(dl, [localPlayer.id]));
      sfx.flip();
      setPhase("localCard");
    } else if (phase === "chain" && rs && !rs.done) {
      doGuess(botGuess(rs), true);
    } else if (phase === "roundEnd") {
      nextRound();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  // vs computer: everyone has picked
  useEffect(() => {
    if (phase === "pick" && allPicked) later(() => { sfx.flip(); beginChain(assignmentOf(deal)); setPhase("reveal"); }, 700);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, allPicked]);

  /* ---------- handlers ---------- */
  function humanPick(i: number) {
    if (!meId || myCardIndex >= 0 || deal.picks[i] !== undefined) return;
    sfx.select();
    setDeal((dl) => (dl.picks[i] !== undefined || Object.values(dl.picks).includes(meId) ? dl : pickCard(dl, i, meId)));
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
    else { beginChain(assignmentOf(deal)); setPhase("allPicked"); }
  }

  const hint = (text: string) => (practice ? <div className="hint" role="note">{text}</div> : null);
  const myRole = rs && meId ? rs.hands[meId] : null;
  const revealed = rs?.revealed ?? {};

  /* ---------- screens ---------- */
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
              <span className="tot">{p.bot ? d.bot : meId === p.id ? d.you : ""}</span>
            </motion.div>
          ))}
        </div>
      </div>
    );
  } else if (phase === "shuffle") {
    body = (
      <div className="center" style={{ display: "flex", flexDirection: "column", gap: 20, paddingTop: 40 }}>
        <div className="shuffle-stage">
          {Array.from({ length: n }, (_, i) => (
            <motion.div key={i} style={{ position: "absolute", left: "50%", top: 0, marginLeft: -40 }}
              animate={fast ? {} : { x: [0, (i - (n - 1) / 2) * 32, -(i - (n - 1) / 2) * 25, 0], rotate: [0, (i - 3) * 9, -(i - 3) * 6, 0] }}
              transition={{ duration: 1.4, ease: "easeInOut" }}>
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
        <div style={{ paddingBottom: 12 }}><PickGrid count={n} picks={deal.picks} label={label} mine={myCardIndex} onPick={humanPick} roundKey={round} reduced={fast} /></div>
        {notice && <p className="on-bg-muted" role="status">{notice}</p>}
      </>
    );
  } else if (phase === "reveal" && rs && meId) {
    body = (
      <>
        {notice && <p className="on-bg-muted" role="status" style={{ textAlign: "center", margin: 0 }}>{notice}</p>}
        <MyCard role={rs.hands[meId]} title={d.yourCard} />
        {hint(d.hintReveal)}
        <button className="btn green" onClick={() => { sfx.tap(); setPhase("announce"); }}>{d.ok}</button>
      </>
    );
  } else if (phase === "handoff") {
    body = (
      <div className="screen center" style={{ paddingTop: 0, minHeight: "70dvh" }}>
        <p className="on-bg-muted" style={{ margin: 0 }}>{d.passTo}</p>
        <Avatar name={localPlayer.name} color={localPlayer.color} size="lg" />
        <h2 className="logo md">{localPlayer.name}</h2>
        <p className="on-bg-muted">{f(d.passHint, { name: localPlayer.name })}</p>
        <button className="btn" onClick={() => { sfx.tap(); setNotice(""); startDeadline(PICK_SECONDS * 1000); setPhase("localPick"); }}>{f(d.iAm, { name: localPlayer.name })}</button>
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
        <div style={{ paddingBottom: 12 }}><PickGrid count={n} picks={deal.picks} label={label} mine={localCardIndex} onPick={localPick} roundKey={round} reduced={fast} /></div>
      </>
    );
  } else if (phase === "localCard" && localCardIndex >= 0) {
    body = (
      <>
        {notice && <p className="on-bg-muted" role="status" style={{ textAlign: "center", margin: 0 }}>{notice}</p>}
        <MyCard role={deal.cards[localCardIndex]} title={`${localPlayer.name} · ${d.yourCard}`} />
        <button className="btn maroon" onClick={() => { sfx.tap(); localNext(); }}>{d.hideAndPass}</button>
      </>
    );
  } else if (phase === "allPicked") {
    body = (
      <div className="screen center" style={{ paddingTop: 0, minHeight: "70dvh" }}>
        <div className="banner green">✓</div>
        <p className="on-bg-muted" style={{ fontSize: 17 }}>{d.allPicked}</p>
        <button className="btn" onClick={() => { sfx.tap(); setPhase("announce"); }}>{d.showCourt}</button>
      </div>
    );
  } else if (phase === "announce" && rs) {
    const raju = holderOf(rs.hands, "raju");
    body = (
      <>
        <Announcement rajuName={byId[raju].name} isMe={raju === meId} />
        <Seats players={P} meId={meId} revealed={revealed} myRole={myRole} totals={match.totals} />
      </>
    );
  } else if (phase === "chain" && rs && finder) {
    const target = targetOf(rs);
    const canGuess = local || finder === meId;
    const opts = eligible(rs).map((id) => ({ ...byId[id], name: label(id) }));
    body = (
      <>
        <ChainHeader finderLabel={label(finder)} finderIsMe={finder === meId} target={target} total={config.guessSeconds} left={left} />
        {hint(canGuess ? d.hintFindYou : d.hintFindOther)}
        {canGuess && <GuessPanel target={target} options={opts} sel={sel} onSel={setSel} onConfirm={() => sel && doGuess(sel)} />}
        {!canGuess && <p className="ivory-text" style={{ textAlign: "center", margin: 0 }}>{f(d.thinking, { name: label(finder) })}</p>}
        <Seats players={P} meId={meId} revealed={revealed} myRole={myRole} finderId={finder} totals={match.totals}
          sel={canGuess ? null : sel} />
      </>
    );
  } else if (phase === "flash" && rs) {
    body = (
      <>
        <div className={`event-grid ${events.length > 1 ? "multiple" : ""}`}>{events.map((ev, i) => (
          <motion.div key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * (fast ? .3 : 1.2) }}>
            <EventFlash ev={ev} label={label} meId={meId} />
          </motion.div>
        ))}</div>
        <Seats players={P} meId={meId} revealed={revealed} myRole={myRole} totals={match.totals} />
      </>
    );
  } else if (phase === "donga" && rs) {
    const donga = holderOf(rs.hands, "donga");
    body = <DongaAnnouncement dongaName={byId[donga].name} isMe={donga === meId}/>;
  } else if (phase === "roundEnd") {
    const rec = match.history[match.history.length - 1];
    body = (
      <>
        <RoundEnd players={P} meId={meId} final={rec.final} points={rec.points} totalsBefore={rec.totalsBefore} totalsAfter={rec.totalsAfter}
          king={rec.king} swaps={rec.guesses.filter((g) => !g.correct).length} left={left} finished={isFinished(match)} onNext={nextRound} />
        {hint(d.hintResult)}
      </>
    );
  }

  return (
    <div className="screen">
      <TopBar title={phase === "intro" ? (practice ? d.practice : d.newGame) : f(d.round, { r: Math.min(phase === "roundEnd" ? round - 1 : round, config.rounds), n: config.rounds })}
        onBack={() => setConfirmQuit(true)} />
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
