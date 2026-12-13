// Raju Rani Mantri – rules engine (chain rules).
// Pure functions only: no UI, no network. Used by the offline game and by the online host.
//
// Each round: the Raju is announced, then each revealed character finds the next one in the chain:
//   4 players: Raju → Rani → Mantri → Donga
//   5 players: Raju → Rani → Mantri → Police → Donga
//   6 players: Raju → Rani → Mantri → Senapathi → Police → Donga
//   7 players: Raju → Rani → Mantri → Senapathi → Vidushakudu → Police → Donga
// Right guess: the accused's card is revealed and they search next.
// Wrong guess: guesser and accused swap cards; the accused now holds the guesser's card and searches.
// When only one hidden player is left, their card is revealed automatically.
// Everyone scores the card they hold at the end of the round.

export type RoleId = "raju" | "rani" | "mantri" | "senapathi" | "vidushakudu" | "police" | "donga";

export const ROLE_POINTS: Record<RoleId, number> = {
  raju: 1000, rani: 900, mantri: 800, senapathi: 700, vidushakudu: 600, police: 500, donga: 0,
};

/** Display order, highest points first. */
export const ROLE_ORDER: RoleId[] = ["raju", "rani", "mantri", "senapathi", "vidushakudu", "police", "donga"];

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 7;

const CHAINS: Record<number, RoleId[]> = {
  4: ["raju", "rani", "mantri", "donga"],
  5: ["raju", "rani", "mantri", "police", "donga"],
  6: ["raju", "rani", "mantri", "senapathi", "police", "donga"],
  7: ["raju", "rani", "mantri", "senapathi", "vidushakudu", "police", "donga"],
};

/** Characters in play for a player count, in chain order. */
export function rolesFor(playerCount: number): RoleId[] {
  const c = CHAINS[playerCount];
  if (!c) throw new Error(`Player count must be ${MIN_PLAYERS}–${MAX_PLAYERS}, got ${playerCount}`);
  return [...c];
}

/** Points handed out in one round (always the same, whatever happens). */
export function pointsPerRound(playerCount: number): number {
  return rolesFor(playerCount).reduce((s, r) => s + ROLE_POINTS[r], 0);
}

/* ---------------- randomness ---------------- */

export type Rng = (maxExclusive: number) => number;

/** Cryptographically secure uniform integer in [0, max), rejection sampling (no modulo bias). */
export const secureRng: Rng = (max) => {
  if (max <= 0) throw new Error("max must be positive");
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
};

export function shuffle<T>(items: readonly T[], rng: Rng = secureRng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------------- dealing ---------------- */

export type PlayerId = string;
export type Assignment = Record<PlayerId, RoleId>;

export interface Deal {
  cards: RoleId[];                  // cards[i] = role on face-down card i
  picks: Record<number, PlayerId>;  // card index → player
}

export function newDeal(playerCount: number, rng: Rng = secureRng): Deal {
  return { cards: shuffle(rolesFor(playerCount), rng), picks: {} };
}

/** Reserve a card. Throws if the card is taken or the player already has one. */
export function pickCard(deal: Deal, cardIndex: number, player: PlayerId): Deal {
  if (!Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex >= deal.cards.length) throw new Error("No such card");
  if (deal.picks[cardIndex] !== undefined) throw new Error("Card already taken");
  if (Object.values(deal.picks).includes(player)) throw new Error("Player already has a card");
  return { ...deal, picks: { ...deal.picks, [cardIndex]: player } };
}

export function availableCards(deal: Deal): number[] {
  return deal.cards.map((_, i) => i).filter((i) => deal.picks[i] === undefined);
}

/** Give every player without a card a random remaining one. */
export function autoAssign(deal: Deal, players: PlayerId[], rng: Rng = secureRng): Deal {
  let d = deal;
  for (const p of players) {
    if (Object.values(d.picks).includes(p)) continue;
    const free = availableCards(d);
    d = pickCard(d, free[rng(free.length)], p);
  }
  return d;
}

export function assignmentOf(deal: Deal): Assignment {
  const a: Assignment = {};
  for (const [idx, p] of Object.entries(deal.picks)) a[p] = deal.cards[Number(idx)];
  return a;
}

export function holderOf(a: Assignment, role: RoleId): PlayerId {
  const p = Object.keys(a).find((k) => a[k] === role);
  if (!p) throw new Error(`No player has ${role}`);
  return p;
}

/* ---------------- a round ---------------- */

export interface GuessRecord {
  step: number;           // index in the chain of the role being searched for
  finder: PlayerId;
  accused: PlayerId;
  target: RoleId;
  correct: boolean;
  finderRole: RoleId;     // the card the finder held when guessing
  accusedRole: RoleId;    // the card the accused held before the guess
}

export interface RoundState {
  chain: RoleId[];
  hands: Assignment;                    // current holdings (change on swaps)
  revealed: Record<PlayerId, RoleId>;   // public cards
  step: number;                         // chain index of the role being searched for
  done: boolean;
  guesses: GuessRecord[];
  autoRevealed: PlayerId[];             // revealed because they were the last hidden player
}

function settle(s: RoundState): RoundState {
  // While exactly one player is hidden, their card must be the next in the chain: reveal it.
  while (!s.done) {
    const hidden = Object.keys(s.hands).filter((p) => s.revealed[p] === undefined);
    if (hidden.length !== 1) break;
    const p = hidden[0];
    if (s.hands[p] !== s.chain[s.step]) throw new Error("Internal error: chain out of order");
    s.revealed[p] = s.hands[p];
    s.autoRevealed.push(p);
    s.step++;
    s.done = s.step >= s.chain.length;
  }
  if (s.step >= s.chain.length) s.done = true;
  return s;
}

export function startRound(a: Assignment): RoundState {
  const players = Object.keys(a);
  const chain = rolesFor(players.length);
  if ([...Object.values(a)].sort().join() !== [...chain].sort().join()) throw new Error("Each character must be dealt exactly once");
  const raju = holderOf(a, "raju");
  return settle({ chain, hands: { ...a }, revealed: { [raju]: "raju" }, step: 1, done: false, guesses: [], autoRevealed: [] });
}

/** Who is searching now. */
export function finderOf(s: RoundState): PlayerId {
  return holderOf(s.hands, s.chain[s.step - 1]);
}

export function targetOf(s: RoundState): RoleId {
  return s.chain[s.step];
}

/** Players the finder may accuse: everyone whose card is still hidden. */
export function eligible(s: RoundState): PlayerId[] {
  return Object.keys(s.hands).filter((p) => s.revealed[p] === undefined);
}

export function makeGuess(state: RoundState, accused: PlayerId): RoundState {
  if (state.done) throw new Error("Round is over");
  if (!eligible(state).includes(accused)) throw new Error("Invalid suspect");
  const s: RoundState = {
    ...state, hands: { ...state.hands }, revealed: { ...state.revealed },
    guesses: [...state.guesses], autoRevealed: [...state.autoRevealed],
  };
  const finder = finderOf(s);
  const target = targetOf(s);
  const finderRole = s.hands[finder];
  const accusedRole = s.hands[accused];
  const correct = accusedRole === target;
  s.guesses.push({ step: s.step, finder, accused, target, correct, finderRole, accusedRole });
  if (correct) {
    s.revealed[accused] = target;
    s.step++;
  } else {
    s.hands[finder] = accusedRole;
    s.hands[accused] = finderRole;
    delete s.revealed[finder];
    s.revealed[accused] = finderRole;
  }
  return settle(s);
}

export function roundPoints(s: RoundState): Record<PlayerId, number> {
  const out: Record<PlayerId, number> = {};
  for (const p of Object.keys(s.hands)) out[p] = ROLE_POINTS[s.hands[p]];
  return out;
}

/** Replay a whole round from the deal and the list of accused players. Throws if anything is invalid. */
export function replayRound(a: Assignment, accusedList: PlayerId[]): RoundState {
  let s = startRound(a);
  for (const acc of accusedList) s = makeGuess(s, acc);
  if (!s.done) throw new Error("Round not finished");
  return s;
}

/* ---------------- a match ---------------- */

export interface RoundRecord {
  round: number;
  initial: Assignment;
  final: Assignment;
  guesses: GuessRecord[];
  points: Record<PlayerId, number>;
  king: PlayerId;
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
  rolesFor(players.length);
  if (new Set(players).size !== players.length) throw new Error("Duplicate players");
  if (!Number.isInteger(rounds) || rounds < 1) throw new Error("Rounds must be at least 1");
  const totals: Record<PlayerId, number> = {};
  players.forEach((p) => (totals[p] = 0));
  return { players: [...players], rounds, totals, history: [] };
}

export const currentRound = (m: MatchState) => m.history.length + 1;
export const isFinished = (m: MatchState) => m.history.length >= m.rounds;

/** Record a finished round. `round` must be the next round number, so a round can never be scored twice. */
export function applyRound(m: MatchState, round: number, initial: Assignment, accusedList: PlayerId[]): MatchState {
  if (isFinished(m)) throw new Error("Match already finished");
  if (round !== currentRound(m)) throw new Error(`Round ${round} is not the current round (${currentRound(m)})`);
  if (Object.keys(initial).sort().join() !== [...m.players].sort().join()) throw new Error("Deal does not match players");
  const s = replayRound(initial, accusedList);
  const points = roundPoints(s);
  if (Object.values(points).reduce((x, y) => x + y, 0) !== pointsPerRound(m.players.length)) throw new Error("Score check failed");
  const totalsAfter = { ...m.totals };
  for (const p of m.players) totalsAfter[p] += points[p];
  const rec: RoundRecord = {
    round, initial: { ...initial }, final: { ...s.hands }, guesses: s.guesses, points,
    king: holderOf(s.hands, "raju"), totalsBefore: { ...m.totals }, totalsAfter,
  };
  return { ...m, totals: totalsAfter, history: [...m.history, rec] };
}

export interface Standing { player: PlayerId; total: number; rank: number; }

/** Highest first; equal totals share a rank (1, 1, 3 …). Works on any totals map. */
export function standingsOf(players: PlayerId[], totals: Record<PlayerId, number>): Standing[] {
  const list = players.map((p) => ({ player: p, total: totals[p] ?? 0 })).sort((x, y) => y.total - x.total);
  return list.map((s) => ({ ...s, rank: list.findIndex((t) => t.total === s.total) + 1 }));
}
export const standings = (m: MatchState) => standingsOf(m.players, m.totals);

export function winnersOf(players: PlayerId[], totals: Record<PlayerId, number>): PlayerId[] {
  const top = Math.max(...players.map((p) => totals[p] ?? 0));
  return players.filter((p) => (totals[p] ?? 0) === top);
}
export const winners = (m: MatchState) => winnersOf(m.players, m.totals);

/* ---------------- bots ---------------- */
// Bots only use public information: who is revealed and who is still hidden.

export type Difficulty = "easy" | "medium" | "hard";

export function botPickCard(deal: Deal, rng: Rng = secureRng): number {
  const free = availableCards(deal);
  return free[rng(free.length)];
}

export function botGuess(s: RoundState, rng: Rng = secureRng): PlayerId {
  const e = eligible(s);
  return e[rng(e.length)];
}

export function botThinkMs(d: Difficulty, rng: Rng = secureRng): number {
  const base = d === "easy" ? 2400 : d === "medium" ? 1700 : 1100;
  return base + rng(800);
}
