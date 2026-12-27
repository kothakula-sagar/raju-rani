import { useEffect, useMemo, useRef, useState } from "react";
import {
  collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, runTransaction, setDoc, updateDoc, deleteDoc,
  serverTimestamp, increment,
} from "firebase/firestore";
import { pickCard, rolesFor, pointsPerRound, type RoleId } from "@rrm/engine";
import { db, signInGoogle, signOut, useUser, isEmulator, type Room, type RoomPlayer, HEARTBEAT_MS, ONLINE_WINDOW_MS, serverNow, setServerOffset } from "./fb";
import { hostTick, startGame, advance, backToLobby, claimHost } from "./host";
import { TopBar, Seg, useT, TimerRing } from "../ui";
import { Seats, PickGrid, MyCard, Announcement, DongaAnnouncement, ChainHeader, GuessPanel, EventFlash, RoundEnd, PAvatar, type TPlayer } from "../game/Table";
import { CharacterArt } from "../characters";
import { RoomComms } from "./RoomComms";
import { LobbyCountdown, LobbyExpiredScreen } from "./LobbyExpiry";
import { lobbyExpired, lobbySeconds } from "./lobbyExpiry";
import { Winner } from "../screens/Winner";
import { AVATAR_COLORS, useStore } from "../store";
import { sfx, buzz, useCountdownSound } from "../sound";
import { guessSoundForPlayer } from "../game/outcomeFeedback";

const LAST_ROOM = "rrm.lastRoom";
const roomRef = (c: string) => doc(db, "rooms", c);

function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const buf = new Uint32Array(6); crypto.getRandomValues(buf);
  return Array.from(buf, (x) => chars[x % chars.length]).join("");
}

export function inviteLink(code: string) {
  return `${location.origin}${location.pathname}?room=${code}${isEmulator ? "&emu=1" : ""}`;
}

export default function OnlineApp({ onExit, initialCode }: { onExit: () => void; initialCode?: string | null }) {
  const { d, f } = useT();
  const { user, ready } = useUser();
  const [code, setCode] = useState<string | null>(null);
  const [expiredCode, setExpiredCode] = useState<string | null>(null);
  const [pendingJoin, setPendingJoin] = useState<string | null>(initialCode ?? null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user && pendingJoin) { const c = pendingJoin; setPendingJoin(null); void join(c); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, pendingJoin]);

  async function doSignIn() {
    setErr(""); setBusy(true);
    try { await signInGoogle(); } catch (e) { setErr(f(d.signInError, { msg: (e as { code?: string; message?: string }).code ?? String(e) })); }
    setBusy(false);
  }

  const me = (): RoomPlayer => ({
    uid: user!.uid, name: (user!.displayName || user!.email?.split("@")[0] || "Player").slice(0, 20), photo: user!.photoURL ?? "",
    color: AVATAR_COLORS[user!.uid.charCodeAt(0) % AVATAR_COLORS.length],
  });

  async function create() {
    setErr(""); setBusy(true);
    try {
      let c = makeCode();
      while ((await getDoc(roomRef(c))).exists()) c = makeCode();
      const room: Room = {
        code: c, hostUid: user!.uid, status: "lobby", players: [me()], playerUids: [user!.uid],
        settings: { rounds: 10, guessSeconds: 20 }, round: 0, phase: "lobby", picks: {}, deadline: 0, revealed: {},
        finder: null, target: null, guessNo: 0, guessReq: null, events: [], totals: {}, history: [],
      };
      await setDoc(roomRef(c), { ...room, createdAt: serverTimestamp(), lobbyOpenedAt: serverTimestamp() });
      enter(c);
    } catch (e) { setErr(String((e as Error).message ?? e)); }
    setBusy(false);
  }

  async function join(c: string) {
    setErr("");
    c = c.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(c)) { setErr(d.badCode); return; }
    setBusy(true);
    try {
      const result = await runTransaction(db, async (tx) => {
        const s = await tx.get(roomRef(c));
        if (!s.exists()) throw new Error(d.noRoom);
        const r = s.data() as Room;
        if (lobbyExpired(r, serverNow())) return "expired";
        if (r.playerUids.includes(user!.uid)) return;
        if (r.status !== "lobby") throw new Error(d.roomStarted);
        if (r.players.length >= 7) throw new Error(d.roomFull);
        tx.update(roomRef(c), { players: [...r.players, me()], playerUids: [...r.playerUids, user!.uid] });
      });
      if (result === "expired") setExpiredCode(c);
      else enter(c);
    } catch (e) {
      // A join can reach Firestore just as the server-side window closes.
      const snap = await getDoc(roomRef(c)).catch(() => null);
      if (snap?.exists() && lobbyExpired(snap.data() as Room, serverNow())) setExpiredCode(c);
      else setErr((e as Error).message);
    }
    setBusy(false);
  }

  function enter(c: string) {
    try { localStorage.setItem(LAST_ROOM, c); } catch { /* ignore */ }
    setExpiredCode(null); setCode(c);
  }

  if (!ready) return <div className="screen center"><p className="on-bg-muted">{d.connecting}</p></div>;

  if (!user) {
    return (
      <div className="screen">
        <TopBar title={d.online} onBack={onExit} />
        <div className="frame" style={{ textAlign: "center" }}>
          <h3>{d.signInTitle}</h3>
          <p className="muted" style={{ marginTop: 0 }}>{d.signInBody}</p>
          <button className="btn" onClick={doSignIn} disabled={busy} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
            {busy ? d.signingIn : d.continueGoogle}
          </button>
          {err && <p className="err" style={{ color: "var(--bad)" }} role="alert">{err}</p>}
        </div>
      </div>
    );
  }

  const backOnline = () => { try { localStorage.removeItem(LAST_ROOM); } catch { /* */ } setCode(null); setExpiredCode(null); setErr(""); };
  if (code) return <RoomScreen key={code} code={code} uid={user.uid} onLeave={backOnline} onCreate={() => void create()} creating={busy} createError={err} />;
  if (expiredCode) return <LobbyExpiredScreen code={expiredCode} onCreate={() => void create()} onBack={backOnline} busy={busy} error={err} />;

  return <OnlineHome onExit={onExit} busy={busy} err={err} onCreate={create} onJoin={join} onRejoin={enter} />;
}

function OnlineHome({ onExit, busy, err, onCreate, onJoin, onRejoin }: {
  onExit: () => void; busy: boolean; err: string; onCreate: () => void; onJoin: (c: string) => void; onRejoin: (c: string) => void;
}) {
  const { d, f } = useT();
  const { user } = useUser();
  const [c, setC] = useState("");
  const [games, setGames] = useState<{ id: string; at?: { toDate: () => Date }; points: number; rank: number; players: number; winner: string }[]>([]);
  const [last, setLast] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    getDocs(query(collection(db, "users", user.uid, "games"), orderBy("at", "desc"), limit(15)))
      .then((s) => setGames(s.docs.map((x) => ({ id: x.id, ...(x.data() as { points: number; rank: number; players: number; winner: string }) })))).catch(() => {});
    const lr = (() => { try { return localStorage.getItem(LAST_ROOM); } catch { return null; } })();
    if (lr) getDoc(roomRef(lr)).then((s) => {
      const r = s.data() as Room | undefined;
      if (r && r.status !== "finished" && !lobbyExpired(r, serverNow()) && r.playerUids.includes(user.uid)) setLast(lr);
    }).catch(() => {});
  }, [user]);

  if (!user) return null;
  const meP: TPlayer = { id: user.uid, name: user.displayName ?? "", color: "#D4AF37", photo: user.photoURL ?? undefined };
  return (
    <div className="screen">
      <TopBar title={d.online} onBack={onExit} />
      <div className="row frame account-row" style={{ padding: 12 }}>
        <PAvatar p={meP} />
        <div className="grow"><b>{user.displayName}</b><div className="muted">{user.email}</div></div>
        <button className="btn ghost small" onClick={() => signOut()}>{d.signOut}</button>
      </div>
      {last && <button className="btn" onClick={() => onRejoin(last)}>{f(d.rejoin, { code: last })}</button>}
      <button className="menu-btn green" onClick={() => { sfx.tap(); onCreate(); }} disabled={busy}>
        <span className="ico" aria-hidden="true">＋</span><span><b>{d.createRoom}</b><small>{d.createRoomSub}</small></span>
      </button>
      <div className="frame">
        <label className="field-label" htmlFor="rcode">{d.joinRoom}</label>
        <div className="row">
          <input id="rcode" className="text grow" value={c} maxLength={6} placeholder={d.codePlaceholder} autoCapitalize="characters" autoComplete="off"
            onChange={(e) => setC(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} style={{ letterSpacing: 4, fontWeight: 700, textTransform: "uppercase" }} />
          <button className="btn small" disabled={busy || c.length !== 6} onClick={() => { sfx.tap(); onJoin(c); }}>{d.join}</button>
        </div>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="frame">
        <h3>{d.myGames}</h3>
        {games.length === 0 ? <p className="muted" style={{ textAlign: "center", margin: 0 }}>{d.noGames}</p> : (
          <table className="score">
            <thead><tr><th>Date</th><th>{d.players}</th><th>{d.rank}</th><th>{d.total}</th></tr></thead>
            <tbody>{games.map((g) => (
              <tr key={g.id}><td>{g.at?.toDate ? g.at.toDate().toLocaleDateString() : ""}</td><td>{g.players}</td><td>{g.rank === 1 ? "🥇" : g.rank}</td><td>{g.points.toLocaleString("en-IN")}</td></tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* ================= a room ================= */

function RoomScreen({ code, uid, onLeave, onCreate, creating, createError }: { code: string; uid: string; onLeave: () => void; onCreate: () => void; creating: boolean; createError: string }) {
  const { d, f } = useT();
  const { settings } = useStore();
  const [room, setRoom] = useState<Room | null>(null);
  const [missing, setMissing] = useState(false);
  const [myHand, setMyHand] = useState<{ round: number; role: RoleId } | null>(null);
  const [now, setNow] = useState(serverNow());
  const lastBeat = useRef(0);
  const [sel, setSel] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  const expired = room !== null && lobbyExpired(room, now);

  // live data
  useEffect(() => onSnapshot(roomRef(code), { includeMetadataChanges: true }, (s) => {
    if (!s.exists()) { setMissing(true); return; }
    const r = s.data({ serverTimestamps: "estimate" }) as Room;
    // learn the server clock from our own confirmed heartbeat
    const mine = r.seen?.[uid];
    if (!s.metadata.hasPendingWrites && mine && lastBeat.current) {
      setServerOffset(mine.toMillis() - lastBeat.current);
      lastBeat.current = 0;
    }
    setRoom(r);
  }, () => setMissing(true)), [code, uid]);
  useEffect(() => onSnapshot(doc(db, "rooms", code, "hands", uid), (s) => setMyHand(s.exists() ? (s.data() as { round: number; role: RoleId }) : null), () => {}), [code, uid]);
  // heartbeat
  useEffect(() => {
    if (expired) return;
    const beat = () => { lastBeat.current = Date.now(); updateDoc(roomRef(code), { [`seen.${uid}`]: serverTimestamp() }).catch(() => {}); };
    beat();
    const t = window.setInterval(beat, HEARTBEAT_MS);
    const vis = () => { if (document.visibilityState === "visible") beat(); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, [code, uid, expired]);

  // clock
  useEffect(() => { const t = window.setInterval(() => setNow(serverNow()), 250); return () => clearInterval(t); }, []);

  const seenAt = (u: string) => room?.seen?.[u]?.toMillis?.() ?? 0;
  const online = useMemo(() => (room ? room.playerUids.filter((u) => u === uid || now - seenAt(u) < ONLINE_WINDOW_MS) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [room, now, uid]);
  const isHost = room?.hostUid === uid;

  // host duties (single-flight)
  const running = useRef(false);
  const roomRefLatest = useRef(room); roomRefLatest.current = room;
  useEffect(() => {
    if (!isHost || room?.status !== "playing") return;
    const tick = async () => {
      const r = roomRefLatest.current;
      if (!r || running.current) return;
      running.current = true;
      try { await hostTick(r); } catch (e) { console.warn("host", e); } finally { running.current = false; }
    };
    void tick();
    const t = window.setInterval(tick, 500);
    return () => clearInterval(t);
  }, [isHost, room]);

  // host failover (at most one attempt every 5 seconds)
  const lastClaim = useRef(0);
  useEffect(() => {
    if (!room || expired || isHost || !online.includes(uid) || now - lastClaim.current < 5000) return;
    const hostSeen = seenAt(room.hostUid);
    if (hostSeen > 0 && now - hostSeen > ONLINE_WINDOW_MS) { lastClaim.current = now; void claimHost(code, uid, online).catch(() => {}); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, isHost, online, now, code, uid, expired]);

  // sounds on phase changes
  const lastPhase = useRef("");
  useEffect(() => {
    if (!room) return;
    const key = `${room.round}-${room.phase}-${room.guessNo}`;
    if (key === lastPhase.current) return;
    lastPhase.current = key;
    if (room.phase === "pick") { sfx.shuffle(); setSel(null); }
    if (room.phase === "announce") sfx.flip();
    if (room.phase === "donga" && room.deadline > serverNow()) sfx.donga(); // public announcement for every device
    if (room.phase === "chain") { setSel(null); if (room.finder === uid) buzz(40); }
    if (room.phase === "flash") {
      const sound = guessSoundForPlayer(room.events[0], uid);
      if (sound === "success") sfx.success();
      else if (sound === "fail") { sfx.fail(); sfx.swipe(.25); }
    }
  }, [room, uid]);
  const announcementKey = useRef("");
  useEffect(() => {
    if (!room || room.phase !== "announce" || room.deadline - now > 3000 || room.deadline <= now) return;
    const key = `${room.code}-${room.round}-${room.deadline}`;
    if (announcementKey.current !== key) { announcementKey.current = key; sfx.announce(); }
  }, [room, now]);
  const left = room ? Math.ceil((room.deadline - now) / 1000) : 0;
  useCountdownSound(!!room && ["pick", "chain", "roundEnd"].includes(room.phase), left, `${room?.phase}-${room?.deadline}`, room?.phase === "roundEnd");
  useEffect(() => { window.scrollTo(0, 0); }, [room?.phase, room?.round, room?.guessNo]);

  if (expired && room) return <LobbyExpiredScreen code={code} onCreate={onCreate} onBack={onLeave} busy={creating} error={createError}/>;
  if (missing || (room && !room.playerUids.includes(uid))) return (
    <div className="screen center"><p className="on-bg-muted">{d.noRoom}</p><button className="btn" onClick={onLeave}>{d.back}</button></div>
  );
  if (!room) return <div className="screen center"><p className="on-bg-muted">{d.connecting}</p></div>;

  const players: TPlayer[] = room.players.map((p) => ({ id: p.uid, name: p.name, photo: p.photo || undefined, color: p.color, online: online.includes(p.uid) }));
  const { label, by } = useNamesPlain(players, uid, d.you);
  const n = room.players.length;
  const withComms = (view: React.ReactNode) => (
    <div className="room-with-comms">
      <RoomComms key={`${code}:${uid}`} code={code} uid={uid} players={players} createdAt={room.createdAt?.toMillis?.() ?? 0}/>
      {view}
    </div>
  );

  async function leave() {
    if (room!.status === "lobby") {
      await runTransaction(db, async (tx) => {
        const s = await tx.get(roomRef(code)); if (!s.exists()) return;
        const r = s.data() as Room;
        const ps = r.players.filter((p) => p.uid !== uid);
        if (!ps.length) { tx.delete(roomRef(code)); return; }
        tx.update(roomRef(code), { players: ps, playerUids: ps.map((p) => p.uid), hostUid: r.hostUid === uid ? ps[0].uid : r.hostUid });
      }).catch(() => {});
    }
    onLeave();
  }

  /* ----- lobby ----- */
  if (room.status === "lobby") {
    const allOnline = room.playerUids.every((u) => online.includes(u));
    const canStart = isHost && n >= 4 && n <= 7 && allOnline && !starting && !expired;
    const host = room.players.find((p) => p.uid === room.hostUid);
    const link = inviteLink(code);
    const inviteText = f(d.inviteText, { code });
    const copy = async () => { try { await navigator.clipboard.writeText(`${inviteText}\n${link}`); setToast(d.linkCopied); setTimeout(() => setToast(""), 2000); } catch { /* */ } };
    const setSetting = (k: "rounds" | "guessSeconds", v: number) => updateDoc(roomRef(code), { [`settings.${k}`]: v }).catch(() => {});
    const remove = (u: string) => runTransaction(db, async (tx) => {
      const r = (await tx.get(roomRef(code))).data() as Room;
      const ps = r.players.filter((p) => p.uid !== u);
      tx.update(roomRef(code), { players: ps, playerUids: ps.map((p) => p.uid) });
    }).catch(() => {});
    return withComms(
      <div className="screen">
        <TopBar title={d.lobby} onBack={() => void leave()} />
        <LobbyCountdown seconds={lobbySeconds(room, now)}/>
        <div className="frame" style={{ textAlign: "center" }}>
          <span className="field-label">{d.roomCode}</span>
          <div className="room-code" aria-label={`${d.roomCode} ${code.split("").join(" ")}`}>{code}</div>
          <span className="field-label">{d.inviteFriends}</span>
          <div className="row" style={{ flexWrap: "wrap", justifyContent: "center" }}>
            <button className="btn small" onClick={copy}>📋 {d.copyLink}</button>
            <a className="btn small green" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }} href={`https://wa.me/?text=${encodeURIComponent(`${inviteText}\n${link}`)}`} target="_blank" rel="noreferrer">💬 {d.whatsapp}</a>
            {typeof navigator.share === "function" && <button className="btn small ghost" onClick={() => navigator.share({ text: inviteText, url: link }).catch(() => {})}>↗ {d.shareInvite}</button>}
          </div>
        </div>
        <div className="frame">
          <h3>{f(d.playersCount, { n })}</h3>
          <div style={{ display: "grid", gap: 8 }}>
            {players.map((p) => (
              <div key={p.id} className="row lobby-player" style={{ minHeight: 48, borderBottom: "1px solid #dcc38e", paddingBottom: 6 }}>
                <span style={{ position: "relative" }}><PAvatar p={p} /><span className={`dot ${p.online ? "on" : ""}`} /></span>
                <span className="grow" style={{ fontWeight: 600 }}>{p.name}{p.id === uid ? ` (${d.you})` : ""}</span>
                {p.id === room.hostUid && <span className="soon" style={{ color: "var(--maroon)" }}>{d.host}</span>}
                <span className="muted">{p.online ? d.onlineNow : d.offlineNow}</span>
                {isHost && p.id !== uid && <button className="btn ghost small" style={{ minHeight: 36, padding: "4px 10px", fontSize: 13 }} onClick={() => remove(p.id)}>{d.remove}</button>}
              </div>
            ))}
          </div>
          <span className="field-label">{d.inPlay} · {f(d.perRound, { n: pointsPerRound(Math.min(7, Math.max(4, n))).toLocaleString("en-IN") })}</span>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center", fontSize: 12, fontWeight: 600 }}>
            {rolesFor(Math.min(7, Math.max(4, n))).map((r, i, arr) => (
              <span key={r} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <span style={{ borderRadius: 6, overflow: "hidden", border: "1.5px solid var(--gold)", display: "inline-block" }}><CharacterArt role={r} size={30} /></span>
                {d.roles[r].name}{i < arr.length - 1 ? " →" : ""}
              </span>
            ))}
          </div>
          {isHost && (
            <>
              <span className="field-label">{d.rounds}</span>
              <Seg label={d.rounds} value={room.settings.rounds} onChange={(v) => setSetting("rounds", v)} options={[5, 10, 15, 20, 30].map((v) => ({ v, label: String(v) }))} />
              <span className="field-label">{d.guessTimer}</span>
              <Seg label={d.guessTimer} value={room.settings.guessSeconds} onChange={(v) => setSetting("guessSeconds", v)} options={[10, 15, 20, 30, 60].map((v) => ({ v, label: f(d.seconds, { n: v }) }))} />
            </>
          )}
          {!isHost && <p className="muted" style={{ marginBottom: 0 }}>{d.rounds}: {room.settings.rounds} · {d.guessTimer}: {f(d.seconds, { n: room.settings.guessSeconds })}</p>}
        </div>
        <p className="on-bg-muted" style={{ textAlign: "center", margin: 0 }} aria-live="polite">
          {n < 4 ? f(d.needMore, { n: 4 - n }) : !allOnline ? d.waitOnline : isHost ? d.readyToStart : f(d.waitHost, { name: host?.name ?? "" })}
        </p>
        {startError && <p className="err" role="alert">{startError}</p>}
        {isHost && <button className="btn green" disabled={!canStart} onClick={async () => {
          sfx.tap(); setStarting(true); setStartError("");
          try { const result = await startGame(room); if (result === "changed") setStartError(d.startFailed); }
          catch { setStartError(d.startFailed); }
          finally { setStarting(false); }
        }}>{d.startGame}</button>}
        <button className="btn ghost" onClick={() => void leave()}>{d.leaveRoom}</button>
        {toast && <div className="toast" role="status">{toast}</div>}
      </div>
    );
  }

  /* ----- finished ----- */
  if (room.status === "finished") {
    return withComms(
      <>
        <Winner summary={{ players, meId: uid, totals: room.totals, history: room.history }}
          onRecord={(score, won) => recordGame(uid, code, room, score, won)}
          onAgain={isHost ? () => void backToLobby(code) : undefined} againLabel={d.playAgain}
          onHome={onLeave} />
      </>
    );
  }

  /* ----- playing ----- */
  const myIdx = Number(Object.keys(room.picks || {}).find((k) => room.picks[k] === uid) ?? -1);
  const myRole = myHand && myHand.round === room.round ? myHand.role : null;
  const hostOffline = !online.includes(room.hostUid);
  let body: React.ReactNode = null;

  if (room.phase === "pick") {
    const picks: Record<number, string> = {};
    Object.entries(room.picks || {}).forEach(([k, v]) => (picks[Number(k)] = v));
    const pick = (i: number) => {
      sfx.select();
      runTransaction(db, async (tx) => {
        const r = (await tx.get(roomRef(code))).data() as Room;
        if (r.phase !== "pick") return;
        const dl = { cards: new Array(r.players.length).fill("raju"), picks: {} as Record<number, string> };
        Object.entries(r.picks || {}).forEach(([k, v]) => (dl.picks[Number(k)] = v));
        pickCard(dl as never, i, uid); // throws if taken / already picked
        tx.update(roomRef(code), { [`picks.${i}`]: uid });
      }).catch(() => {});
    };
    body = (
      <>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="banner small">{d.pickCard}</div>
          <TimerRing total={15} left={left} />
        </div>
        <p className="on-bg-muted" style={{ margin: 0, textAlign: "center" }}>{myIdx >= 0 ? d.waitingPicks : d.pickHint}</p>
        <div style={{ paddingBottom: 12 }}><PickGrid count={n} picks={picks} label={label} mine={myIdx} onPick={pick} roundKey={room.round} reduced={settings.reducedMotion} /></div>
        <Seats players={players} meId={uid} revealed={{}} totals={room.totals} hostId={room.hostUid} showOnline />
      </>
    );
  } else if (room.phase === "announce") {
    const msLeft = room.deadline - now;
    const raju = Object.keys(room.revealed).find((k) => room.revealed[k] === "raju") ?? "";
    body = msLeft > 3000 && myRole ? <MyCard role={myRole} title={d.yourCard} /> : (
      <>
        <Announcement rajuName={by[raju]?.name ?? ""} isMe={raju === uid} />
        <Seats players={players} meId={uid} revealed={room.revealed} myRole={myRole} totals={room.totals} hostId={room.hostUid} showOnline />
      </>
    );
  } else if (room.phase === "chain" && room.finder && room.target) {
    const mine = room.finder === uid;
    const opts = players.filter((p) => room.revealed[p.id] === undefined).map((p) => ({ ...p, name: label(p.id) }));
    const sent = room.guessReq && room.guessReq.guessNo === room.guessNo;
    const sendGuess = () => {
      if (!sel || sent) return;
      updateDoc(roomRef(code), { guessReq: { by: uid, accused: sel, guessNo: room.guessNo } }).catch(() => {});
    };
    body = (
      <>
        <ChainHeader finderLabel={label(room.finder)} finderIsMe={mine} target={room.target} total={room.settings.guessSeconds} left={left} />
        {mine && !sent && <GuessPanel target={room.target} options={opts} sel={sel} onSel={setSel} onConfirm={sendGuess} />}
        {(!mine || sent) && <p className="ivory-text" style={{ textAlign: "center", margin: 0 }}>{f(d.thinking, { name: label(room.finder) })}</p>}
        <Seats players={players} meId={uid} revealed={room.revealed} myRole={myRole} finderId={room.finder} totals={room.totals} hostId={room.hostUid} showOnline />
      </>
    );
  } else if (room.phase === "flash") {
    body = (
      <>
        <div className={`event-grid ${room.events.length > 1 ? "multiple" : ""}`}>{room.events.map((ev, i) => <EventFlash key={`${room.guessNo}-${i}`} ev={ev} label={label} meId={uid} />)}</div>
        <Seats players={players} meId={uid} revealed={room.revealed} myRole={myRole} totals={room.totals} hostId={room.hostUid} showOnline />
      </>
    );
  } else if (room.phase === "donga") {
    const donga = Object.keys(room.revealed).find(id => room.revealed[id] === "donga");
    if (donga) body = <DongaAnnouncement dongaName={by[donga]?.name ?? ""} isMe={donga === uid}/>;
  } else if (room.phase === "roundEnd") {
    const rec = room.history[room.history.length - 1];
    if (rec) body = (
      <RoundEnd players={players} meId={uid} final={rec.final} points={rec.points} totalsBefore={rec.totalsBefore} totalsAfter={rec.totalsAfter}
        king={rec.king} swaps={rec.guesses.filter((g) => !g.correct).length} left={left} finished={room.round >= room.settings.rounds}
        onNext={isHost ? () => void advance(room) : undefined} />
    );
  }

  return withComms(
    <div className="screen">
      <TopBar title={f(d.round, { r: room.round, n: room.settings.rounds })} onBack={() => setConfirmLeave(true)} />
      {confirmLeave && (
        <div className="frame" role="alertdialog" aria-label={d.quit}>
          <p style={{ margin: "0 0 12px", textAlign: "center", fontWeight: 600 }}>{d.quitConfirm}</p>
          <div className="row">
            <button className="btn maroon small grow" onClick={() => void leave()}>{d.quit}</button>
            <button className="btn small grow" onClick={() => setConfirmLeave(false)}>{d.continue}</button>
          </div>
        </div>
      )}
      {hostOffline && <p className="hint" role="status">{d.hostGone}</p>}
      {body}
    </div>
  );
}


function useNamesPlain(players: TPlayer[], meId: string, you: string) {
  const by = Object.fromEntries(players.map((p) => [p.id, p]));
  return { by, label: (id: string) => (id === meId ? you : by[id]?.name ?? "?") };
}

async function recordGame(uid: string, code: string, room: Room, score: number, won: boolean) {
  const gRef = doc(db, "users", uid, "games", `${code}-${room.startedAt ?? 0}`);
  const uRef = doc(db, "users", uid);
  const sorted = [...room.playerUids].sort((a, b) => (room.totals[b] ?? 0) - (room.totals[a] ?? 0));
  const rank = sorted.findIndex((u) => (room.totals[u] ?? 0) === (room.totals[uid] ?? 0)) + 1;
  try {
    await runTransaction(db, async (tx) => {
      if ((await tx.get(gRef)).exists()) return;
      tx.set(gRef, { at: serverTimestamp(), room: code, points: score, rank, players: room.players.length, rounds: room.settings.rounds, won,
        winner: (room.winners ?? []).map((w) => room.players.find((p) => p.uid === w)?.name ?? "").join(", ") });
      tx.set(uRef, { onlineGames: increment(1), onlineWins: increment(won ? 1 : 0), onlinePoints: increment(score) }, { merge: true });
    });
  } catch { /* offline — not recorded */ }
}

