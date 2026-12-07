import { NextResponse } from "next/server";
import { peerRank } from "@/lib/insights";
import { readViewer } from "@/lib/read-viewer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = { name: string; tokens: number; cost?: number };

// The database builds breakdown, but read it as untrusted anyway.
function rows(value: unknown, withCost: boolean): Row[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
    .map((r) => {
      const row: Row = { name: typeof r.name === "string" ? r.name.slice(0, 120) : "", tokens: Number(r.tokens) };
      if (withCost) row.cost = Number.isFinite(Number(r.cost)) ? Number(r.cost) : 0;
      return row;
    })
    .filter((r) => r.name && Number.isFinite(r.tokens) && r.tokens > 0);
}

// The signed-in person's synced days (from `npx aitokenmaxxing sync`), newest first, for the
// app's Usage tab. Up to a year.
export async function GET(request: Request) {
  const { supabase, user, denied } = await readViewer(request, true);
  if (denied) return denied;
  if (!supabase || !user) {
    return NextResponse.json({ error: "Sign in to see your usage." }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("burns")
    .select("id, usage_day, tokens, cost, breakdown, created_at")
    .eq("user_id", user.id)
    .eq("source", "sync")
    .not("usage_day", "is", null)
    .order("usage_day", { ascending: false })
    .limit(366);
  if (error) {
    return NextResponse.json({ error: "Could not load your usage. Try again." }, { status: 500 });
  }

  const days = (data ?? []).map((b) => {
    const breakdown =
      b.breakdown && typeof b.breakdown === "object" && !Array.isArray(b.breakdown)
        ? (b.breakdown as Record<string, unknown>)
        : {};
    const share = Number(breakdown.cacheShare);
    return {
      id: b.id,
      day: b.usage_day as string,
      tokens: Number(b.tokens) || 0,
      cost: Number(b.cost) || 0,
      tools: rows(breakdown.tools, false),
      models: rows(breakdown.models, true),
      cacheShare: breakdown.cacheShare != null && share >= 0 && share <= 1 ? share : null,
      sessions: Number.isInteger(Number(breakdown.sessions)) ? Number(breakdown.sessions) : 0,
      computers: Number.isInteger(Number(breakdown.computers)) ? Number(breakdown.computers) : 1,
      lastActivityAt: b.created_at,
    };
  });

  // Where their last 30 days rank among everyone who syncs (null until there are 5 people).
  const rank = await peerRank(user.id).catch(() => null);

  return NextResponse.json({ days, rank }, { headers: { "Cache-Control": "private, no-store" } });
}
