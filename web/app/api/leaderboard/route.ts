import { NextResponse } from "next/server";
import { readViewer } from "@/lib/read-viewer";
import { getUserById } from "@/lib/social";
import { friendsLeaderboard, leaderboard, placeOf } from "@/lib/store";
import type { Range } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID: Range[] = ["day", "week", "month", "all"];

// Everyone, or with ?scope=friends the signed-in person and the people they follow. The iPhone app
// and the command read `entries`; the website also shows `me`, your own place.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const raw = (url.searchParams.get("range") || "day") as Range;
  const range: Range = VALID.includes(raw) ? raw : "day";
  const friends = url.searchParams.get("scope") === "friends";
  const { supabase, user, denied } = await readViewer(req, true);
  if (denied) return denied;

  if (friends) {
    if (!supabase || !user) return NextResponse.json({ error: "Sign in to see your friends." }, { status: 401 });
    const [entries, person] = await Promise.all([friendsLeaderboard(range, supabase), getUserById(user.id, supabase)]);
    const mine = entries.find((entry) => entry.handle === person?.handle);
    return NextResponse.json({ range, entries, me: mine ? { handle: mine.handle, rank: mine.rank, totalTokens: mine.totalTokens } : null });
  }

  const [entries, person, place] = await Promise.all([
    leaderboard(range, 100, supabase),
    supabase && user ? getUserById(user.id, supabase) : undefined,
    supabase && user ? placeOf(user.id, range, supabase) : null,
  ]);
  const me = person ? { handle: person.handle, rank: place?.rank ?? null, totalTokens: place?.totalTokens ?? 0 } : null;
  return NextResponse.json({ range, entries, me });
}
