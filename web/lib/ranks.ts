import { compact } from "./format";
import type { Board, BoardEntry, Range } from "./types";

export type Scope = "everyone" | "friends";

export const during: Record<Range, string> = {
  day: "in the last 24 hours",
  week: "in the last 7 days",
  month: "in the last 30 days",
  all: "of all time",
};

export const ranked = (board: Board) => board.entries.filter((e) => e.rank != null);

/** How far your place is from the person before you, or after you when you lead. Null without a rank. */
export function nextStep({ me, ...board }: Board, range: Range, scope: Scope): string | null {
  if (!me?.rank) return null;
  const people = ranked({ me, ...board });
  const gap = (other: BoardEntry) => compact(Math.abs(other.totalTokens - me.totalTokens));
  const tied = (other: BoardEntry) => other.totalTokens === me.totalTokens;
  const at = people.findIndex((e) => e.handle === me.handle);
  // The list stops at 100 people, and your own place can be below it.
  if (at < 0) return people.length ? `${gap(people[people.length - 1])} more puts you in the top ${people.length}.` : "";
  const ahead = people[at - 1];
  if (ahead) return tied(ahead) ? `As many as ${ahead.displayName}.` : `${gap(ahead)} more puts you ahead of ${ahead.displayName}.`;
  const behind = people[at + 1];
  if (behind) return tied(behind) ? `As many as ${behind.displayName}.` : `${gap(behind)} ahead of ${behind.displayName}.`;
  return `${scope === "friends" ? "None of your friends have" : "Nobody else has"} synced ${range === "all" ? "yet" : during[range]}.`;
}
