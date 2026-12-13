// Raju Rani Mantri – rules engine.
// Pure functions only: no UI, no network. The same code will run inside Cloud Functions in Phase 3.

export type RoleId =
  | "raju" | "rani" | "senapathi" | "sainikudu" | "vidushakudu" | "mantri" | "donga";

export interface RoleInfo {
  id: RoleId;
  points: number;          // fixed points (Mantri/Donga depend on the guess)
  publicReveal: boolean;   // revealed to everyone before the guess
}

export const ROLES: Record<RoleId, RoleInfo> = {
  raju:        { id: "raju",        points: 1000, publicReveal: true },
  rani:        { id: "rani",        points: 500,  publicReveal: false },
  senapathi:   { id: "senapathi",   points: 400,  publicReveal: false },
  sainikudu:   { id: "sainikudu",   points: 300,  publicReveal: false },
  vidushakudu: { id: "vidushakudu", points: 200,  publicReveal: false },
  mantri:      { id: "mantri",      points: 100,  publicReveal: true },
  donga:       { id: "donga",       points: 0,    publicReveal: false },
};

/** Display order, highest points first. */
export const ROLE_ORDER: RoleId[] = ["raju", "rani", "senapathi", "sainikudu", "vidushakudu", "mantri", "donga"];

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 7;

/** Characters in play for a player count (spec section 3). */
export function rolesFor(playerCount: number): RoleId[] {
  if (!Number.isInteger(playerCount) || playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) {
    throw new Error(`Player count must be ${MIN_PLAYERS}–${MAX_PLAYERS}, got ${playerCount}`);
  }
  const base: RoleId[] = ["raju", "rani", "mantri", "donga"];
  const extra: RoleId[] = ["senapathi", "sainikudu", "vidushakudu"];
  return [...base, ...extra.slice(0, playerCount - 4)];
}

/** Points handed out in one round — always the same whatever the guess. */
export function pointsPerRound(playerCount: number): number {
  return rolesFor(playerCount).reduce((s, r) => s + (r === "mantri" || r === "donga" ? 0 : ROLES[r].points), 0) + 100;
}

/* ---------------- randomness ---------------- */

export type Rng = (maxExclusive: number) => number;

/** Cryptographically secure uniform integer in [0, max), using rejection sampling (no modulo bias). */
export const secureRng: Rng = (max) => {
  if (max <= 0) throw new Error("max must be positive");
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
};

/** Fisher–Yates shuffle; returns a new array. */
export function shuffle<T>(items: readonly T[], rng: Rng = secureRng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------------- a round ---------------- */

export type PlayerId = string;

export interface Deal {
  /** cards[i] = the role printed on face-down card i */
  cards: RoleId[];
  /** picks[cardIndex] = player who took it */
  picks: Record<number, PlayerId>;
}

export function newDeal(playerCount: number, rng: Rng = secureRng): Deal {
  return { cards: shuffle(rolesFor(playerCount), rng), picks: {} };
}

/** Reserve a card. Throws if the card is taken or the player already has one (atomic in one call). */
export function pickCard(deal: Deal, cardIndex: number, player: PlayerId): Deal {
  if (cardIndex < 0 || cardIndex >= deal.cards.length) throw new Error("No such card");
  if (deal.picks[cardIndex] !== undefined) throw new Error("Card already taken");
  if (Object.values(deal.picks).includes(player)) throw new Error("Player already has a card");
  return { ...deal, picks: { ...deal.picks, [cardIndex]: player } };
}

export function availableCards(deal: Deal): number[] {
  return deal.cards.map((_, i) => i).filter((i) => deal.picks[i] === undefined);
}

/** Give every player without a card a random remaining one (pick timer ran out). */
export function autoAssign(deal: Deal, players: PlayerId[], rng: Rng = secureRng): Deal {
  let d = deal;
  const have = new Set(Object.values(d.picks));
  for (const p of players) {
    if (have.has(p)) continue;
    const free = availableCards(d);
    d = pickCard(d, free[rng(free.length)], p);
  }
  return d;
}

export type Assignment = Record<PlayerId, RoleId>;

export function assignmentOf(deal: Deal): Assignment {
  const a: Assignment = {};
  for (const [idx, p] of Object.entries(deal.picks)) a[p] = deal.cards[Number(idx)];
  return a;
}

export function playerWithRole(a: Assignment, role: RoleId): PlayerId {
  const p = Object.keys(a).find((k) => a[k] === role);
  if (!p) throw new Error(`No player has ${role}`);
  return p;
}

/** Everyone the Mantri may accuse: all players except the Raju and the Mantri. */
export function suspects(a: Assignment): PlayerId[] {
  return Object.keys(a).filter((p) => a[p] !== "raju" && a[p] !== "mantri");
}

export interface RoundScore {
  points: Record<PlayerId, number>;
  correct: boolean;
  guess: PlayerId | null; // null = timed out
  mantri: PlayerId;
  donga: PlayerId;
}

/** Score one round. guess === null means the timer ran out (counts as wrong). */
export function scoreRound(a: Assignment, guess: PlayerId | null): RoundScore {
  const mantri = playerWithRole(a, "mantri");
  const donga = playerWithRole(a, "donga");
  if (guess !== null && !suspects(a).includes(guess)) throw new Error("Invalid suspect");
  const correct = guess === donga;
  const points: Record<PlayerId, number> = {};
  for (const p of Object.keys(a)) {
    const r = a[p];
    if (r === "mantri") points[p] = correct ? 100 : 0;
    else if (r === "donga") points[p] = correct ? 0 : 100;
    else points[p] = ROLES[r].points;
  }
  return { points, correct, guess, mantri, donga };
}

/* ---------------- a match ---------------- */

export interface RoundRecord extends RoundScore {
  round: number;
  assignment: Assignment;
  totalsBefore: Record<PlayerId, number>;
  totalsAfter: Record<PlayerId, number>;
}

export interface MatchState {
  players: PlayerId[];
  rounds: number;
  totals: Record<PlayerId, number>;
  history: RoundRecord[];
}

export function newMatch(players: PlayerId[], rounds: number): MatchState {
  rolesFor(players.length); // validates count
  if (new Set(players).size !== players.length) throw new Error("Duplicate players");
  if (!Number.isInteger(rounds) || rounds < 1) throw new Error("Rounds must be at least 1");
  const totals: Record<PlayerId, number> = {};
  players.forEach((p) => (totals[p] = 0));
  return { players: [...players], rounds, totals, history: [] };
}

export const currentRound = (m: MatchState) => m.history.length + 1;
export const isFinished = (m: MatchState) => m.history.length >= m.rounds;

/**
 * Record a round. `round` must be the next round number, so the same round can never be scored twice.
 */
export function applyRound(m: MatchState, round: number, a: Assignment, guess: PlayerId | null): MatchState {
  if (isFinished(m)) throw new Error("Match already finished");
  if (round !== currentRound(m)) throw new Error(`Round ${round} is not the current round (${currentRound(m)})`);
  const keys = Object.keys(a).sort();
  if (keys.length !== m.players.length || keys.join() !== [...m.players].sort().join()) throw new Error("Assignment does not match players");
  const roles = Object.values(a).sort();
  if (roles.join() !== [...rolesFor(m.players.length)].sort().join()) throw new Error("Each character must be dealt exactly once");
  const s = scoreRound(a, guess);
  const sum = Object.values(s.points).reduce((x, y) => x + y, 0);
  if (sum !== pointsPerRound(m.players.length)) throw new Error("Score check failed");
  const totalsAfter = { ...m.totals };
  for (const p of m.players) totalsAfter[p] += s.points[p];
  const rec: RoundRecord = { ...s, round, assignment: { ...a }, totalsBefore: { ...m.totals }, totalsAfter };
  return { ...m, totals: totalsAfter, history: [...m.history, rec] };
}

export interface Standing { player: PlayerId; total: number; rank: number; }

/** Ranked highest first; equal totals share a rank (1, 1, 3 …). */
export function standings(m: MatchState): Standing[] {
  const list = m.players.map((p) => ({ player: p, total: m.totals[p] })).sort((x, y) => y.total - x.total);
  return list.map((s, i) => ({ ...s, rank: list.findIndex((t) => t.total === s.total) + 1 }));
}

/** Joint winners in classic mode. */
export function winners(m: MatchState): PlayerId[] {
  const top = Math.max(...m.players.map((p) => m.totals[p]));
  return m.players.filter((p) => m.totals[p] === top);
}

/* ---------------- bots ---------------- */
// Bots only ever see public information: who the Raju and the Mantri are, and the suspect list.

export type Difficulty = "easy" | "medium" | "hard";

export function botPickCard(deal: Deal, rng: Rng = secureRng): number {
  const free = availableCards(deal);
  return free[rng(free.length)];
}

/** A bot Mantri's guess. With no hidden information every suspect is equally likely, at every difficulty. */
export function botGuess(suspectIds: PlayerId[], rng: Rng = secureRng): PlayerId {
  return suspectIds[rng(suspectIds.length)];
}

/** How long a bot "thinks" before acting, in ms. Difficulty changes pace only. */
export function botThinkMs(d: Difficulty, rng: Rng = secureRng): number {
  const base = d === "easy" ? 2600 : d === "medium" ? 1800 : 1100;
  return base + rng(900);
}
