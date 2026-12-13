import type { RoundState } from "@rrm/engine";
import type { ChainEvent } from "./Table";

/** Describe what one guess did, for the flash screen. */
export function describeGuess(before: RoundState, after: RoundState, random = false): ChainEvent[] {
  const g = after.guesses[after.guesses.length - 1];
  const out: ChainEvent[] = [];
  if (g.correct) out.push({ kind: "found", finder: g.finder, accused: g.accused, role: g.target, random });
  else out.push({ kind: "swap", finder: g.finder, accused: g.accused, finderNewRole: g.accusedRole, accusedNewRole: g.finderRole, random });
  for (const p of after.autoRevealed.slice(before.autoRevealed.length)) out.push({ kind: "last", player: p, role: after.revealed[p] });
  return out;
}

