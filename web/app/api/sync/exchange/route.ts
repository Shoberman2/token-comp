import { NextResponse } from "next/server";
import { createPublicSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The command trades a one-time code from /connect for its sync token. A code it was started with
// (`npx aitokenmaxxing XXXXX-XXXXX`) is enough by itself. A code from approving a login the command
// began also needs the verifier only that command knows.
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Accounts are not configured." }, { status: 501 });
  }
  const body = await request.json().catch(() => null);
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const verifier = typeof body?.verifier === "string" ? body.verifier : "";
  const pairing = /^[0-9A-Z]{5}-?[0-9A-Z]{5}$/i.test(code);
  if (!pairing && (!/^btc_[0-9a-f]{32}$/.test(code) || verifier.length < 43 || verifier.length > 128)) {
    return NextResponse.json({ error: "That code doesn't look right. Run npx aitokenmaxxing login again." }, { status: 400 });
  }

  const supabase = createPublicSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Accounts are not configured." }, { status: 501 });
  const { data, error } = pairing
    ? await supabase.rpc("use_pair_code", { p_code: code, p_label: typeof body?.name === "string" ? body.name : "" })
    : await supabase.rpc("exchange_sync_code", { p_code: code, p_verifier: verifier });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: error.code === "28000" ? 401 : 400 });
  }

  const result = (data ?? {}) as { token?: string; handle?: string };
  return NextResponse.json(
    { token: result.token, handle: result.handle ?? null },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
