import { describe, it, expect } from "vitest";
import {
  rolesFor, pointsPerRound, newDeal, pickCard, autoAssign, assignmentOf, availableCards, shuffle, secureRng,
  startRound, makeGuess, finderOf, targetOf, eligible, roundPoints, replayRound, botGuess,
  newMatch, applyRound, isFinished, standings, winners, ROLE_POINTS,
  type Assignment, type RoundState,
} from "../src/index";

const players = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const deal = (n: number) => assignmentOf(autoAssign(newDeal(n), players(n)));

/** Play a round with random guesses; returns the final state and the accused list. */
function playRandom(a: Assignment): { s: RoundState; accused: string[] } {
  let s = startRound(a);
  const accused: string[] = [];
  let guard = 0;
  while (!s.done) {
    const g = botGuess(s);
    accused.push(g);
    s = makeGuess(s, g);
    if (++guard > 5000) throw new Error("did not end");
  }
  return { s, accused };
}

describe("setup", () => {
  it("chains match the agreed order", () => {
    expect(rolesFor(4)).toEqual(["raju", "rani", "mantri", "donga"]);
    expect(rolesFor(5)).toEqual(["raju", "rani", "mantri", "police", "donga"]);
    expect(rolesFor(6)).toEqual(["raju", "rani", "mantri", "senapathi", "police", "donga"]);
    expect(rolesFor(7)).toEqual(["raju", "rani", "mantri", "senapathi", "vidushakudu", "police", "donga"]);
  });
  it("rejects 3 and 8 players", () => {
    expect(() => rolesFor(3)).toThrow();
    expect(() => rolesFor(8)).toThrow();
  });
  it("points per round", () => {
    expect(ROLE_POINTS).toEqual({ raju: 1000, rani: 900, mantri: 800, senapathi: 700, vidushakudu: 600, police: 500, donga: 0 });
    expect([4, 5, 6, 7].map(pointsPerRound)).toEqual([2700, 3200, 3900, 4500]);
  });
});

describe("dealing", () => {
  for (const n of [4, 5, 6, 7]) {
    it(`${n} players: one card each, no duplicates (2,000 deals)`, () => {
      for (let k = 0; k < 2000; k++) {
        const a = deal(n);
        expect(Object.keys(a).length).toBe(n);
        expect(Object.values(a).sort()).toEqual([...rolesFor(n)].sort());
      }
    });
  }
  it("a taken card cannot be picked again; a player cannot take two", () => {
    let d = pickCard(newDeal(4), 0, "p1");
    expect(() => pickCard(d, 0, "p2")).toThrow("taken");
    expect(() => pickCard(d, 1, "p1")).toThrow("already has");
    expect(availableCards(d)).toEqual([1, 2, 3]);
    d = autoAssign(d, players(4));
    expect(d.picks[0]).toBe("p1");
    expect(Object.keys(d.picks).length).toBe(4);
  });
  it("shuffle is roughly uniform", () => {
    const counts = [0, 0, 0, 0];
    for (let k = 0; k < 40000; k++) counts[shuffle([0, 1, 2, 3], secureRng).indexOf(0)]++;
    for (const c of counts) expect(Math.abs(c - 10000)).toBeLessThan(600);
  });
});

describe("the chain", () => {
  const a5: Assignment = { p1: "raju", p2: "rani", p3: "mantri", p4: "police", p5: "donga" };

  it("starts with the Raju revealed, searching for the Rani", () => {
    const s = startRound(a5);
    expect(s.revealed).toEqual({ p1: "raju" });
    expect(finderOf(s)).toBe("p1");
    expect(targetOf(s)).toBe("rani");
    expect(eligible(s).sort()).toEqual(["p2", "p3", "p4", "p5"]);
  });

  it("a right guess reveals the card and the found player searches next", () => {
    const s = makeGuess(startRound(a5), "p2");
    expect(s.revealed.p2).toBe("rani");
    expect(finderOf(s)).toBe("p2");
    expect(targetOf(s)).toBe("mantri");
  });

  it("a wrong guess swaps cards: the accused takes the guesser's card and searches", () => {
    const s = makeGuess(startRound(a5), "p4"); // Raju accuses the Police
    expect(s.hands.p1).toBe("police");
    expect(s.hands.p4).toBe("raju");
    expect(s.revealed).toEqual({ p4: "raju" });
    expect(finderOf(s)).toBe("p4");
    expect(targetOf(s)).toBe("rani");
    expect(eligible(s)).toContain("p1");
  });

  it("the last hidden card is revealed automatically and the round ends", () => {
    let s = startRound(a5);
    s = makeGuess(s, "p2"); s = makeGuess(s, "p3");
    s = makeGuess(s, "p4"); // Mantri finds Police → only the Donga is left
    expect(s.done).toBe(true);
    expect(s.autoRevealed).toEqual(["p5"]);
    expect(roundPoints(s)).toEqual({ p1: 1000, p2: 900, p3: 800, p4: 500, p5: 0 });
  });

  it("4 players: once the Mantri is found the Donga is automatic", () => {
    let s = startRound({ a: "raju", b: "rani", c: "mantri", d: "donga" });
    s = makeGuess(s, "b"); s = makeGuess(s, "c");
    expect(s.done).toBe(true);
  });

  it("cannot accuse yourself, a revealed player, or guess after the end", () => {
    const s = startRound(a5);
    expect(() => makeGuess(s, "p1")).toThrow();
    const s2 = makeGuess(s, "p2");
    expect(() => makeGuess(s2, "p2")).toThrow();
    const done = replayRound(a5, ["p2", "p3", "p4"]);
    expect(() => makeGuess(done, "p5")).toThrow();
  });

  for (const n of [4, 5, 6, 7]) {
    it(`${n} players: 2,000 random rounds always end with every card dealt once and the right point total`, () => {
      for (let k = 0; k < 2000; k++) {
        const { s } = playRandom(deal(n));
        expect(Object.values(s.hands).sort()).toEqual([...rolesFor(n)].sort());
        expect(Object.keys(s.revealed).length).toBe(n);
        expect(Object.values(roundPoints(s)).reduce((x, y) => x + y, 0)).toBe(pointsPerRound(n));
      }
    });
  }
});

describe("a match", () => {
  for (const n of [4, 5, 6, 7]) {
    it(`${n} players, 10 rounds: totals add up exactly`, () => {
      let m = newMatch(players(n), 10);
      for (let r = 1; r <= 10; r++) {
        const a = deal(n);
        m = applyRound(m, r, a, playRandom(a).accused);
      }
      expect(isFinished(m)).toBe(true);
      expect(Object.values(m.totals).reduce((x, y) => x + y, 0)).toBe(pointsPerRound(n) * 10);
      for (const h of m.history) expect(h.final[h.king]).toBe("raju");
    });
  }
  it("a round cannot be scored twice, and no round after the last", () => {
    let m = newMatch(players(4), 1);
    const a = deal(4);
    const acc = playRandom(a).accused;
    m = applyRound(m, 1, a, acc);
    expect(() => applyRound(m, 1, a, acc)).toThrow();
  });
  it("rejects an unfinished or invalid round", () => {
    const m = newMatch(["a", "b", "c", "d"], 2);
    const a: Assignment = { a: "raju", b: "rani", c: "mantri", d: "donga" };
    expect(() => applyRound(m, 1, a, ["b"])).toThrow("not finished");
    expect(() => applyRound(m, 1, a, ["a"])).toThrow();
    expect(() => applyRound(m, 1, { a: "raju", b: "raju", c: "mantri", d: "donga" }, [])).toThrow();
  });
  it("equal top totals are joint winners and share rank 1", () => {
    const m = { ...newMatch(players(4), 1), totals: { p1: 1900, p2: 1900, p3: 900, p4: 0 } };
    expect(winners(m).sort()).toEqual(["p1", "p2"]);
    expect(standings(m).map((s) => s.rank)).toEqual([1, 1, 3, 4]);
  });
});
