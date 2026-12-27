// Host duties for an online room (free Firebase plan: the host's device deals and referees).
// Every function re-checks the room state, so running it twice is harmless.
import { doc, getDoc, runTransaction, updateDoc, writeBatch, serverTimestamp } from "firebase/firestore";
import {
  newDeal, autoAssign, assignmentOf, startRound, makeGuess, finderOf, targetOf, eligible, roundPoints,
  holderOf, botGuess, type Deal, type RoundState, type Assignment,
} from "@rrm/engine";
import { describeGuess } from "../game/describe";
import { lobbyExpired } from "./lobbyExpiry";
import { DONGA_ANNOUNCE_MS } from "../game/roundAnnouncement";
import { db, serverNow, type Room, type PrivateDeal, type RoundRec, PICK_MS, ANNOUNCE_MS, FLASH_MS, NEXT_MS } from "./fb";

const roomRef = (code: string) => doc(db, "rooms", code);
const dealRef = (code: string) => doc(db, "rooms", code, "private", "deal");
const handRef = (code: string, uid: string) => doc(db, "rooms", code, "hands", uid);

function stateOf(p: PrivateDeal): RoundState {
  let s = startRound(p.initial!);
  for (const a of p.accused) s = makeGuess(s, a);
  return s;
}

export async function startGame(room: Room): Promise<"started" | "expired" | "changed"> {
  // Re-read the lobby and deal the first round in one atomic transaction.
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(room.code));
    if (!snap.exists()) return "changed";
    const r = snap.data() as Room;
    if (r.status !== "lobby" || r.hostUid !== room.hostUid) return "changed";
    const now = serverNow();
    if (lobbyExpired(r, now)) return "expired";
    const n = r.players.length;
    if (n < 4 || n > 7) return "changed";
    const deal = newDeal(n);
    const totals = Object.fromEntries(r.playerUids.map(u => [u, 0]));
    tx.set(dealRef(r.code), { round: 1, cards: deal.cards, initial: null, accused: [] } satisfies PrivateDeal);
    tx.update(roomRef(r.code), {
      status: "playing", totals, history: [], winners: [], startedAt: now,
      round: 1, phase: "pick", picks: {}, deadline: now + PICK_MS, revealed: {},
      finder: null, target: null, guessNo: 0, guessReq: null, events: [],
    });
    return "started";
  });
}

/** Called by the host on every room change and every half second. */
export async function hostTick(room: Room): Promise<void> {
  if (room.status !== "playing") return;
  const now = serverNow();
  const n = room.players.length;
  const code = room.code;

  if (room.phase === "pick") {
    const picked = Object.keys(room.picks || {}).length;
    if (picked < n && now < room.deadline) return;
    const priv = (await getDoc(dealRef(code))).data() as PrivateDeal | undefined;
    if (!priv || priv.round !== room.round || priv.initial) return;
    let deal: Deal = { cards: priv.cards, picks: {} };
    for (const [k, v] of Object.entries(room.picks || {})) deal.picks[Number(k)] = v;
    deal = autoAssign(deal, room.playerUids);
    const a: Assignment = assignmentOf(deal);
    const s = startRound(a);
    const b = writeBatch(db);
    for (const uid of room.playerUids) b.set(handRef(code, uid), { round: room.round, role: a[uid], v: 0 });
    b.set(dealRef(code), { ...priv, initial: a, accused: [] });
    const picks: Record<string, string> = {};
    Object.entries(deal.picks).forEach(([k, v]) => (picks[k] = v));
    b.update(roomRef(code), { phase: "announce", picks, revealed: s.revealed, deadline: now + ANNOUNCE_MS });
    await b.commit();
    return;
  }

  if (room.phase === "announce") {
    if (now < room.deadline) return;
    const priv = (await getDoc(dealRef(code))).data() as PrivateDeal;
    const s = stateOf(priv);
    await updateDoc(roomRef(code), { phase: "chain", finder: finderOf(s), target: targetOf(s), deadline: now + room.settings.guessSeconds * 1000 });
    return;
  }

  if (room.phase === "chain") {
    const req = room.guessReq;
    const valid = req && req.guessNo === room.guessNo && req.by === room.finder;
    if (!valid && now < room.deadline) return;
    const priv = (await getDoc(dealRef(code))).data() as PrivateDeal;
    const s = stateOf(priv);
    if (s.done || finderOf(s) !== room.finder) return;
    let accused = valid ? req!.accused : botGuess(s);
    if (!eligible(s).includes(accused)) accused = botGuess(s);
    const next = makeGuess(s, accused);
    const events = describeGuess(s, next, !valid);
    const b = writeBatch(db);
    b.set(dealRef(code), { ...priv, accused: [...priv.accused, accused] });
    const g = next.guesses[next.guesses.length - 1];
    if (!g.correct) {
      b.set(handRef(code, g.finder), { round: room.round, role: next.hands[g.finder], v: next.guesses.length });
      b.set(handRef(code, g.accused), { round: room.round, role: next.hands[g.accused], v: next.guesses.length });
    }
    b.update(roomRef(code), {
      phase: "flash", revealed: next.revealed, events, guessNo: room.guessNo + 1, guessReq: null,
      deadline: now + FLASH_MS + (events.length > 1 ? 1200 : 0),
    });
    await b.commit();
    return;
  }

  if (room.phase === "flash") {
    if (now < room.deadline) return;
    const priv = (await getDoc(dealRef(code))).data() as PrivateDeal;
    const s = stateOf(priv);
    if (!s.done) {
      await updateDoc(roomRef(code), { phase: "chain", finder: finderOf(s), target: targetOf(s), deadline: now + room.settings.guessSeconds * 1000 });
      return;
    }
    // round finished: score it exactly once (transaction checks the round number)
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef(code));
      const r = snap.data() as Room;
      if (r.phase !== "flash" || r.round !== room.round || (r.history || []).some((h) => h.round === r.round)) return;
      const points = roundPoints(s);
      const totalsAfter = { ...r.totals };
      for (const u of r.playerUids) totalsAfter[u] = (totalsAfter[u] ?? 0) + points[u];
      const rec: RoundRec = {
        round: r.round, king: holderOf(s.hands, "raju"), final: s.hands, points, totalsBefore: r.totals, totalsAfter,
        guesses: s.guesses.map((x) => ({ correct: x.correct })),
      };
      tx.update(roomRef(code), { phase: "donga", totals: totalsAfter, history: [...(r.history || []), rec], revealed: s.hands, deadline: now + DONGA_ANNOUNCE_MS });
    });
    return;
  }

  if (room.phase === "donga") {
    if (now < room.deadline) return;
    // Advance exactly once, even if the host reconnects or a stale tick runs.
    await runTransaction(db, async tx => {
      const snap = await tx.get(roomRef(code));
      if (!snap.exists()) return;
      const r = snap.data() as Room;
      if (r.status !== "playing" || r.phase !== "donga" || r.round !== room.round || r.hostUid !== room.hostUid || serverNow() < r.deadline) return;
      tx.update(roomRef(code), { phase: "roundEnd", deadline: serverNow() + NEXT_MS });
    });
    return;
  }

  if (room.phase === "roundEnd") {
    if (now < room.deadline) return;
    await advance(room);
  }
}

export async function advance(room: Room) {
  if (room.phase !== "roundEnd") return;
  // The host's manual Next action and automatic deadline can fire together.
  // Read the current round inside a transaction so only one new deal is committed.
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef(room.code));
    if (!snap.exists()) return;
    const r = snap.data() as Room;
    if (r.phase !== "roundEnd" || r.round !== room.round || r.hostUid !== room.hostUid || r.status !== "playing") return;
    if (r.round >= r.settings.rounds) {
      const top = Math.max(...r.playerUids.map((u) => r.totals[u] ?? 0));
      tx.update(roomRef(r.code), { status: "finished", phase: "done", winners: r.playerUids.filter((u) => (r.totals[u] ?? 0) === top) });
    } else {
      const round = r.round + 1, d = newDeal(r.players.length);
      tx.set(dealRef(r.code), { round, cards: d.cards, initial: null, accused: [] } satisfies PrivateDeal);
      tx.update(roomRef(r.code), { round, phase: "pick", picks: {}, deadline: serverNow() + PICK_MS, revealed: {}, finder: null, target: null, guessNo: 0, guessReq: null, events: [] });
    }
  });
}

/** Host: reset a finished room so the same friends can play again. */
export async function backToLobby(code: string) {
  await runTransaction(db, async tx => {
    const snap = await tx.get(roomRef(code));
    if (!snap.exists() || (snap.data() as Room).status !== "finished") return;
    tx.update(roomRef(code), {
      status: "lobby", phase: "lobby", lobbyOpenedAt: serverTimestamp(), round: 0, picks: {}, revealed: {}, finder: null, target: null, guessNo: 0,
      guessReq: null, events: [], totals: {}, history: [], winners: [],
    });
  });
}

/** Any player: take over as host if the host has been offline too long (first online player in seat order). */
export async function claimHost(code: string, me: string, onlineUids: string[]) {
  await runTransaction(db, async (tx) => {
    const r = (await tx.get(roomRef(code))).data() as Room;
    if (!r || lobbyExpired(r, serverNow()) || onlineUids.includes(r.hostUid)) return;
    const next = r.playerUids.find((u) => onlineUids.includes(u));
    if (next !== me) return;
    tx.update(roomRef(code), { hostUid: me });
  });
}
