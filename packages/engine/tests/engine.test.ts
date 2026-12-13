import { describe, it, expect } from "vitest";
import {
  rolesFor, pointsPerRound, newDeal, pickCard, autoAssign, assignmentOf, suspects, scoreRound,
  newMatch, applyRound, standings, winners, isFinished, shuffle, secureRng, botGuess, availableCards,
  type Assignment, type Rng,
} from "../src/index";

const players = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const fullDeal = (n: number, rng?: Rng) => autoAssign(newDeal(n, rng), players(n), rng);

describe("player configurations", () => {
  const expected: Record<number, string[]> = {
    4: ["raju", "rani", "mantri", "donga"],
    5: ["raju", "rani", "mantri", "donga", "senapathi"],
    6: ["raju", "rani", "mantri", "donga", "senapathi", "sainikudu"],
    7: ["raju", "rani", "mantri", "donga", "senapathi", "sainikudu", "vidushakudu"],
  };
  for (const n of [4, 5, 6, 7]) {
    it(`${n} players get the right characters, each once`, () => {
      expect(rolesFor(n).sort()).toEqual([...expected[n]].sort());
      expect(new Set(rolesFor(n)).size).toBe(n);
    });
  }
  it("rejects 3 and 8 players", () => {
    expect(() => rolesFor(3)).toThrow();
    expect(() => rolesFor(8)).toThrow();
  });
  it("points per round match the spec", () => {
    expect([4, 5, 6, 7].map(pointsPerRound)).toEqual([1600, 2000, 2300, 2500]);
  });
});

describe("dealing", () => {
  for (const n of [4, 5, 6, 7]) {
    it(`${n} players: every player gets exactly one card, no duplicates (2,000 deals)`, () => {
      for (let k = 0; k < 2000; k++) {
        const a = assignmentOf(fullDeal(n));
        expect(Object.keys(a).length).toBe(n);
        expect(Object.values(a).sort()).toEqual([...rolesFor(n)].sort());
      }
    });
  }
  it("a taken card cannot be picked again, and a player cannot take two", () => {
    let d = newDeal(4);
    d = pickCard(d, 0, "p1");
    expect(() => pickCard(d, 0, "p2")).toThrow("taken");
    expect(() => pickCard(d, 1, "p1")).toThrow("already has");
    expect(availableCards(d)).toEqual([1, 2, 3]);
  });
  it("auto-assign fills only players without a card", () => {
    let d = pickCard(newDeal(5), 3, "p2");
    d = autoAssign(d, players(5));
    expect(d.picks[3]).toBe("p2");
    expect(Object.keys(d.picks).length).toBe(5);
  });
  it("shuffle is roughly uniform", () => {
    const counts = [0, 0, 0, 0];
    for (let k = 0; k < 40000; k++) counts[shuffle([0, 1, 2, 3], secureRng).indexOf(0)]++;
    for (const c of counts) expect(Math.abs(c - 10000)).toBeLessThan(600);
  });
});

describe("guessing and scoring", () => {
  const a7: Assignment = { p1: "raju", p2: "rani", p3: "senapathi", p4: "sainikudu", p5: "vidushakudu", p6: "mantri", p7: "donga" };
  it("suspects exclude the Raju and the Mantri", () => {
    for (const n of [4, 5, 6, 7]) expect(suspects(assignmentOf(fullDeal(n))).length).toBe(n - 2);
    expect(suspects(a7).sort()).toEqual(["p2", "p3", "p4", "p5", "p7"]);
  });
  it("correct guess: Mantri 100, Donga 0", () => {
    const s = scoreRound(a7, "p7");
    expect(s.correct).toBe(true);
    expect(s.points).toEqual({ p1: 1000, p2: 500, p3: 400, p4: 300, p5: 200, p6: 100, p7: 0 });
  });
  it("wrong guess: Mantri 0, Donga 100", () => {
    const s = scoreRound(a7, "p2");
    expect(s.correct).toBe(false);
    expect(s.points.p6).toBe(0);
    expect(s.points.p7).toBe(100);
    expect(s.points.p2).toBe(500);
  });
  it("timeout counts as a wrong guess", () => {
    const s = scoreRound(a7, null);
    expect(s.correct).toBe(false);
    expect(s.points.p7).toBe(100);
    expect(s.points.p6).toBe(0);
  });
  it("the Mantri cannot accuse himself or the Raju", () => {
    expect(() => scoreRound(a7, "p6")).toThrow();
    expect(() => scoreRound(a7, "p1")).toThrow();
  });
  it("bots only guess eligible suspects", () => {
    const s = suspects(a7);
    for (let k = 0; k < 500; k++) expect(s).toContain(botGuess(s));
  });
});

describe("a match", () => {
  for (const n of [4, 5, 6, 7]) {
    it(`${n} players, 10 rounds: totals add up exactly`, () => {
      let m = newMatch(players(n), 10);
      for (let r = 1; r <= 10; r++) {
        const a = assignmentOf(fullDeal(n));
        const g = r % 3 === 0 ? null : botGuess(suspects(a));
        m = applyRound(m, r, a, g);
      }
      expect(isFinished(m)).toBe(true);
      const sum = Object.values(m.totals).reduce((x, y) => x + y, 0);
      expect(sum).toBe(pointsPerRound(n) * 10);
      expect(m.history.length).toBe(10);
    });
  }
  it("a round cannot be scored twice", () => {
    let m = newMatch(players(4), 5);
    const a = assignmentOf(fullDeal(4));
    m = applyRound(m, 1, a, null);
    expect(() => applyRound(m, 1, a, null)).toThrow();
  });
  it("no rounds after the last", () => {
    let m = newMatch(players(4), 1);
    m = applyRound(m, 1, assignmentOf(fullDeal(4)), null);
    expect(() => applyRound(m, 2, assignmentOf(fullDeal(4)), null)).toThrow("finished");
  });
  it("rejects a deal with a duplicate character", () => {
    const m = newMatch(players(4), 3);
    expect(() => applyRound(m, 1, { p1: "raju", p2: "raju", p3: "mantri", p4: "donga" }, null)).toThrow();
  });
  it("equal top totals are joint winners and share rank 1", () => {
    const m = { ...newMatch(players(4), 1), totals: { p1: 1500, p2: 1500, p3: 900, p4: 100 } };
    expect(winners(m).sort()).toEqual(["p1", "p2"]);
    expect(standings(m).map((s) => s.rank)).toEqual([1, 1, 3, 4]);
  });
});
