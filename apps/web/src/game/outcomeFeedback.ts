import type { ChainEvent } from "./Table";

/** A private outcome belongs to the original finder, even if a wrong guess swaps their role.
 * A null listener is shared-device pass-and-play, where all seats use one speaker. */
export function guessSoundForPlayer(event: ChainEvent | undefined, listenerId: string | null): "success" | "fail" | null {
  if (!event || event.kind === "last") return null;
  if (listenerId !== null && event.finder !== listenerId) return null;
  return event.kind === "found" ? "success" : "fail";
}

/** A shared-device match announces its winner once; private devices celebrate their own wins. */
export function victorySoundForPlayer(winners: readonly string[], listenerId: string | null): boolean {
  return listenerId === null || winners.includes(listenerId);
}
