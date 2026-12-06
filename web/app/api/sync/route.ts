import { NextResponse } from "next/server";
import { createPublicSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// `npx aitokenmaxxing sync` posts here with its per-computer sync token. Only daily totals
// arrive: no prompts, code, file names or project names.

const TOOLS = new Set(["Claude Code", "Codex"]);
const MAX_DAYS = 31;

type DayInput = {
  day?: unknown;
  at?: unknown;
  tools?: unknown;
  models?: unknown;
  cacheShare?: unknown;
  sessions?: unknown;
};

function syncToken(request: Request) {
  const header = request.headers.get("authorization")?.trim() ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  return /^btm_[0-9a-f]{48}$/.test(token) ? token : "";
}

function count(value: unknown, max = 100_000_000_000) {
  const n = typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), max) : 0;
}

function money(value: unknown) {
  const n = typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n * 100) / 100, 1_000_000) : 0;
}

function cleanDay(input: DayInput, client: string) {
  if (typeof input.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.day)) return null;

  const tools = (Array.isArray(input.tools) ? input.tools : [])
    .map((t) => ({ name: String(t?.name ?? ""), tokens: count(t?.tokens) }))
    .filter((t) => TOOLS.has(t.name) && t.tokens > 0)
    .slice(0, TOOLS.size);
  const tokens = tools.reduce((sum, t) => sum + t.tokens, 0);
  if (tokens <= 0) return null;

  const models = (Array.isArray(input.models) ? input.models : [])
    .map((m) => ({
      name: String(m?.name ?? "").trim().slice(0, 120),
      tokens: count(m?.tokens),
      cost: money(m?.cost),
    }))
    .filter((m) => m.name && m.tokens > 0)
    .sort((a, b) => b.tokens - a.tokens)
    .slice(0, 6);

  const share = typeof input.cacheShare === "number" && input.cacheShare >= 0 && input.cacheShare <= 1
    ? Math.round(input.cacheShare * 1000) / 1000
    : null;
  const at = typeof input.at === "string" && !Number.isNaN(Date.parse(input.at)) ? input.at : null;
  const toolNames = tools.map((t) => t.name).join(" + ");

  return {
    day: input.day,
    at,
    tokens,
    cost: Math.round(models.reduce((sum, m) => sum + m.cost, 0) * 100) / 100,
    model: models[0]?.name || tools[0].name,
    caption: `Synced from ${toolNames} · npx aitokenmaxxing`,
    breakdown: {
      tools,
      models,
      cacheShare: share,
      sessions: count(input.sessions, 100_000),
      client,
    },
  };
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Accounts are not configured." }, { status: 501 });
  }
  const token = syncToken(request);
  if (!token) {
    return NextResponse.json(
      { error: "This computer is not connected. Run: npx aitokenmaxxing login" },
      { status: 401 }
    );
  }

  const body = await request.json().catch(() => null);
  const rawDays: DayInput[] = Array.isArray(body?.days) ? body.days : [];
  if (rawDays.length > MAX_DAYS) {
    return NextResponse.json({ error: `Send at most ${MAX_DAYS} days at a time.` }, { status: 400 });
  }
  const client = String(body?.client ?? "").slice(0, 40) || "unknown";
  const days = rawDays.map((d) => cleanDay(d ?? {}, client)).filter((d) => d !== null);

  const supabase = createPublicSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Accounts are not configured." }, { status: 501 });

  const { data, error } = await supabase.rpc("sync_usage", {
    p_token: token,
    p_days: days as unknown as Json,
  });
  if (error) {
    const status = error.code === "28000" ? 401 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  const result = (data ?? {}) as { handle?: string; burns?: { day: string; id: string; tokens: number }[] };
  const origin = new URL(request.url).origin;
  return NextResponse.json({
    handle: result.handle ?? null,
    profileUrl: result.handle ? `${origin}/u/${result.handle}` : null,
    burns: result.burns ?? [],
  });
}

// `npx aitokenmaxxing logout` disconnects this computer.
export async function DELETE(request: Request) {
  const token = syncToken(request);
  const supabase = createPublicSupabaseClient();
  if (!token || !supabase) return NextResponse.json({ ok: true });
  const { error } = await supabase.rpc("revoke_sync_token", { p_token: token });
  if (error) return NextResponse.json({ error: "Could not disconnect this computer." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
