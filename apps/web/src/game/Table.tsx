// Presentational pieces shared by the offline and online games.
import { motion } from "framer-motion";
import type { RoleId } from "@rrm/engine";
import { standingsOf } from "@rrm/engine";
import { Avatar, BigCard, PlayingCard, TimerRing, useT } from "../ui";
import { sfx } from "../sound";

export interface TPlayer { id: string; name: string; color: string; photo?: string; bot?: boolean; online?: boolean; }

export function PAvatar({ p, size = "sm" }: { p: TPlayer; size?: "" | "sm" | "lg" }) {
  if (p.photo) {
    const px = size === "lg" ? 72 : size === "sm" ? 36 : 48;
    return <img src={p.photo} alt="" referrerPolicy="no-referrer" width={px} height={px} className={`avatar ${size}`} style={{ objectFit: "cover", background: p.color }} />;
  }
  return <Avatar name={p.name} color={p.color} size={size} />;
}

export type ChainEvent =
  | { kind: "found"; finder: string; accused: string; role: RoleId; random?: boolean }
  | { kind: "swap"; finder: string; accused: string; finderNewRole: RoleId | null; accusedNewRole: RoleId; random?: boolean }
  | { kind: "last"; player: string; role: RoleId };

export function useNames(players: TPlayer[], meId: string | null) {
  const { d } = useT();
  const by = Object.fromEntries(players.map((p) => [p.id, p]));
  return { by, label: (id: string) => (meId && id === meId ? d.you : by[id]?.name ?? "?") };
}

/** Seats around the court. Revealed roles are public; `myRole` is shown only on my own seat. */
export function Seats({ players, meId, revealed, myRole, finderId, totals, selectable, sel, onSelect, hostId, showOnline }: {
  players: TPlayer[]; meId: string | null; revealed: Record<string, RoleId>; myRole?: RoleId | null; finderId?: string | null;
  totals: Record<string, number>; selectable?: string[] | null; sel?: string | null; onSelect?: (id: string) => void;
  hostId?: string; showOnline?: boolean;
}) {
  const { d } = useT();
  return (
    <div className="court">
      {players.map((p) => {
        const pub = revealed[p.id];
        const mine = meId === p.id && !pub && myRole ? myRole : null;
        const can = !!selectable?.includes(p.id);
        return (
          <button key={p.id}
            className={`seat ${can ? "pickable" : ""} ${sel === p.id ? "selected" : ""} ${finderId === p.id ? "finder" : ""} ${selectable && !can ? "dim" : ""}`}
            onClick={can && onSelect ? () => { sfx.select(); onSelect(p.id); } : undefined}
            disabled={!can} aria-pressed={can ? sel === p.id : undefined}>
            {meId === p.id && <span className="tag">{d.you}</span>}
            {hostId === p.id && <span className="tag" style={{ left: -4, right: "auto" }}>{d.host}</span>}
            <span style={{ position: "relative" }}>
              <PAvatar p={p} />
              {showOnline && <span className={`dot ${p.online ? "on" : ""}`} aria-label={p.online ? d.onlineNow : d.offlineNow} />}
            </span>
            <span className="nm" title={p.name}>{p.name}</span>
            <span className="role">{pub ? d.roles[pub].name : mine ? `🔒 ${d.roles[mine].name}` : "?"}</span>
            <span className="tot">{(totals[p.id] ?? 0).toLocaleString("en-IN")}</span>
          </button>
        );
      })}
    </div>
  );
}

export function PickGrid({ count, picks, label, mine, onPick, roundKey, reduced }: {
  count: number; picks: Record<number, string>; label: (id: string) => string; mine: number;
  onPick?: (i: number) => void; roundKey: string | number; reduced: boolean;
}) {
  const { d } = useT();
  const w = count <= 4 ? 76 : 72;
  return (
    <div className="card-grid" style={{ gridTemplateColumns: `repeat(${Math.min(4, count)}, minmax(0, ${w}px))` }}>
      {Array.from({ length: count }, (_, i) => {
        const owner = picks[i];
        return (
          <motion.div key={`${roundKey}-${i}`} initial={reduced ? false : { y: -40, opacity: 0, rotate: i % 2 ? 8 : -8 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ delay: i * 0.06 }}>
            <PlayingCard width={w} taken={owner !== undefined && i !== mine} owner={owner !== undefined ? label(owner) : undefined}
              onClick={onPick && owner === undefined && mine < 0 ? () => onPick(i) : undefined}
              label={owner === undefined ? `${d.pickCard} ${i + 1}` : label(owner)} />
          </motion.div>
        );
      })}
    </div>
  );
}

export function MyCard({ role, title }: { role: RoleId; title: string }) {
  const { d } = useT();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="banner">{title}</div>
      <motion.div initial={{ rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ duration: .6 }}>
        <BigCard role={role} />
      </motion.div>
      <div className="frame" style={{ textAlign: "center" }}>
        <h3>{d.roles[role].title}</h3>
        <p style={{ margin: "0 0 6px" }}>{d.roles[role].line}</p>
        <p className="muted" style={{ margin: 0 }}>{d.keepSecret}</p>
      </div>
    </div>
  );
}

export function Announcement({ rajuName, isMe }: { rajuName: string; isMe: boolean }) {
  const { d, f } = useT();
  return (
    <div className="spotlight" style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "center" }}>
      <div className="banner">{d.announcement}</div>
      <motion.div initial={{ scale: .6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: .5 }} className="announcement-content">
        <div className="announcement-card"><BigCard role="raju" /></div>
        <h2 className="logo md" style={{ fontSize: 22, marginTop: 10 }}>{isMe ? d.youAreRaju : f(d.isRaju, { name: rajuName })}</h2>
        <div className="frame" style={{ marginTop: 10 }}>
          <p style={{ margin: 0, fontFamily: "Noto Sans Telugu, sans-serif", fontWeight: 600, fontSize: 17 }}>“{d.rajuSays}”</p>
          <p className="muted" style={{ margin: "6px 0 0" }}>{d.rajuSaysTr}</p>
        </div>
      </motion.div>
    </div>
  );
}

/** Public end-of-round announcement; sound is triggered by the shared game phase. */
export function DongaAnnouncement({ dongaName, isMe }: { dongaName: string; isMe: boolean }) {
  const { d, f } = useT();
  return (
    <div className="spotlight" style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "center" }} role="status">
      <div className="banner">{d.dongaAnnouncement}</div>
      <motion.div initial={{ scale: .6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: .5 }} className="announcement-content">
        <div className="announcement-card"><BigCard role="donga" /></div>
        <h2 className="logo md" style={{ fontSize: 22, marginTop: 10 }}>{isMe ? d.youAreDonga : f(d.isDonga, { name: dongaName })}</h2>
        <p className="on-bg-muted" style={{ margin: "8px 0 0" }}>{d.dongaRevealed}</p>
      </motion.div>
    </div>
  );
}

export function ChainHeader({ finderLabel, finderIsMe, target, total, left }: { finderLabel: string; finderIsMe: boolean; target: RoleId; total: number; left: number }) {
  const { d, f } = useT();
  const role = d.roles[target].name;
  return (
    <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
      <div className="banner small" style={{ flex: 1, textAlign: "left" }}>{finderIsMe ? f(d.youMustFind, { role }) : f(d.mustFind, { name: finderLabel, role })}</div>
      <TimerRing total={total} left={left} />
    </div>
  );
}

export function GuessPanel({ target, options, sel, onSel, onConfirm }: { target: RoleId; options: TPlayer[]; sel: string | null; onSel: (id: string) => void; onConfirm: () => void }) {
  const { d, f } = useT();
  return (
    <div className="frame">
      <h3>{f(d.chooseWho, { role: d.roles[target].name })}</h3>
      <div className="suspects" role="radiogroup" aria-label={f(d.chooseWho, { role: d.roles[target].name })}>
        {options.map((p) => (
          <button key={p.id} className="suspect" role="radio" aria-checked={sel === p.id} aria-pressed={sel === p.id} onClick={() => { sfx.select(); onSel(p.id); }}>
            <PAvatar p={p} /><span>{p.name}</span><span className="radio" aria-hidden="true" />
          </button>
        ))}
      </div>
      <div style={{ marginTop: 14 }}>
        <button className="btn green" disabled={!sel} onClick={() => { if (sel) { sfx.tap(); onConfirm(); } }}>{sel ? d.confirmGuess : d.selectFirst}</button>
      </div>
    </div>
  );
}

export function EventFlash({ ev, label, meId }: { ev: ChainEvent; label: (id: string) => string; meId: string | null }) {
  const { d, f } = useT();
  let title = "", sub = "", ok = true, role: RoleId;
  if (ev.kind === "found") {
    title = f(ev.finder === meId ? d.youFound : d.found, { name: label(ev.accused), role: d.roles[ev.role].name });
    role = ev.role;
  } else if (ev.kind === "swap") {
    ok = false;
    title = f(d.wrong, { a: label(ev.finder), b: label(ev.accused) });
    sub = f(d.nowHolds, { name: label(ev.accused), role: d.roles[ev.accusedNewRole].name });
    if (ev.finder === meId && ev.finderNewRole) sub += " · " + f(d.youNowHold, { role: d.roles[ev.finderNewRole].name });
    role = ev.accusedNewRole;
  } else {
    title = f(ev.player === meId ? d.youLastLeft : d.lastLeft, { name: label(ev.player), role: d.roles[ev.role].name });
    role = ev.role;
  }
  return (
    <motion.div className={`result-flash ${ok ? "ok" : "bad"}`} role="status" initial={{ scale: .85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: .3 }}>
      {"random" in ev && ev.random && <p className="on-bg-muted" style={{ margin: 0 }}>{d.timeUpRandom}</p>}
      <h2 style={{ fontSize: 22 }}>{title}</h2>
      {sub && <p className="ivory-text" style={{ margin: "0 0 6px" }}>{sub}</p>}
      <motion.div className="event-card" initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} transition={{ duration: .5 }}>
        <BigCard role={role} />
      </motion.div>
    </motion.div>
  );
}

export function RoundEnd({ players, meId, final, points, totalsBefore, totalsAfter, king, swaps, left, finished, onNext }: {
  players: TPlayer[]; meId: string | null; final: Record<string, RoleId>; points: Record<string, number>;
  totalsBefore: Record<string, number>; totalsAfter: Record<string, number>; king: string; swaps: number;
  left: number; finished: boolean; onNext?: () => void;
}) {
  const { d, f } = useT();
  const { label, by } = useNames(players, meId);
  const st = standingsOf(players.map((p) => p.id), totalsAfter);
  const rankOf = Object.fromEntries(st.map((s) => [s.player, s.rank]));
  const order = [...players].sort((a, b) => rankOf[a.id] - rankOf[b.id]);
  const n = players.length;
  return (
    <>
      <div className="banner">{d.roundResult}</div>
      {onNext ? <button className="round-countdown countdown-action" onClick={() => { sfx.tap(); onNext(); }}><span>{finished ? d.seeWinner : d.nextRound}</span><strong>{Math.max(0, left)}s →</strong></button>
        : <div className="round-countdown" role="status"><span>{finished ? d.seeWinner : d.nextRound}</span><strong>{Math.max(0, left)}s</strong></div>}
      <div className="row" style={{ justifyContent: "center", gap: 10 }}>
        <span style={{ fontSize: 26 }} aria-hidden="true">👑</span>
        <PAvatar p={by[king]} />
        <span className="ivory-text" style={{ fontWeight: 700 }}>{d.kingOfRound}: {label(king)}</span>
      </div>
      <div className="card-grid" style={{ gridTemplateColumns: `repeat(${Math.min(4, n)}, minmax(0, 72px))` }}>
        {players.map((p) => (
          <div key={p.id}><PlayingCard width={72} role={final[p.id]} flipped owner={label(p.id)} label={`${label(p.id)}: ${d.roles[final[p.id]].name}`} /></div>
        ))}
      </div>
      <div className="frame" style={{ paddingTop: 12, marginTop: 6 }}>
        <p className="muted" style={{ textAlign: "center", margin: "0 0 8px" }}>{d.swaps}: {swaps}</p>
        <table className="score round-score">
          <thead><tr><th>{d.rank}</th><th style={{ textAlign: "left" }}>{d.players}</th><th>{d.prev}</th><th>{d.pts}</th><th>{d.total}</th></tr></thead>
          <tbody>
            {order.map((p) => (
              <tr key={p.id} className={meId === p.id ? "me" : ""}>
                <td>{rankOf[p.id]}</td>
                <td><div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}><PAvatar p={p} />{label(p.id)}</div></td>
                <td>{(totalsBefore[p.id] ?? 0).toLocaleString("en-IN")}</td>
                <td className={points[p.id] ? "plus" : "zero"}>+{points[p.id]}</td>
                <td><b>{(totalsAfter[p.id] ?? 0).toLocaleString("en-IN")}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      
    </>
  );
}
