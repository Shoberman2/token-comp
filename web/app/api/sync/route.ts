import { NextResponse } from "next/server";
import { createPublicSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// `npx aitokenmaxxing sync` posts here with its per-computer sync token. Only daily totals
// arrive: no prompts, code, file names or project names. The sync_usage() function checks and
// rebuilds every field, so this route only gates size and shape.

const MAX_DAYS = 31;
const MAX_BODY_BYTES = 256 * 1024;

function syncToken(request: Request) {
  const header = request.headers.get("authorization")?.trim() ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  return /^btm_[0-9a-f]{48}$/.test(token) ? token : "";
}

async function readJson(request: Request): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) throw new Error("too-large");
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new Error("too-large");
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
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

  let body: unknown;
  try {
    body = await readJson(request);
  } catch (error) {
    const tooLarge = error instanceof Error && error.message === "too-large";
    return NextResponse.json(
      { error: tooLarge ? "That sync is too large." : "Send JSON." },
      { status: tooLarge ? 413 : 400 }
    );
  }

  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const days = Array.isArray(record.days) ? record.days : [];
  if (days.length > MAX_DAYS) {
    return NextResponse.json({ error: `Send at most ${MAX_DAYS} days at a time.` }, { status: 400 });
  }
  const device = typeof record.device === "string" ? record.device : "";

  const supabase = createPublicSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Accounts are not configured." }, { status: 501 });

  const { data, error } = await supabase.rpc("sync_usage", {
    p_token: token,
    p_device: device,
    p_days: days as Json,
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

// `npx aitokenmaxxing logout` disconnects this computer. Success means the token no longer works.
export async function DELETE(request: Request) {
  const token = syncToken(request);
  const supabase = createPublicSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Accounts are not configured." }, { status: 501 });
  if (!token) return NextResponse.json({ ok: true, revoked: false });
  const { data, error } = await supabase.rpc("revoke_sync_token", { p_token: token });
  if (error) return NextResponse.json({ error: "Could not disconnect this computer." }, { status: 500 });
  return NextResponse.json({ ok: true, revoked: data === true });
}
