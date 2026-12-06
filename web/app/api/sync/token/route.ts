import { NextResponse } from "next/server";
import { getAuthenticatedRequest, isSupabaseConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The /connect page calls this when someone approves a computer. It returns a one-time code,
// not a token: only the command that started the login holds the verifier to exchange it.
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Accounts are not configured." }, { status: 501 });
  }
  const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (type !== "application/json") {
    return NextResponse.json({ error: "Send JSON." }, { status: 415 });
  }
  // Cookie sessions only count from this site's own pages.
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  }

  const { supabase, user } = await getAuthenticatedRequest(request);
  if (!supabase || !user) {
    return NextResponse.json({ error: "Sign in before connecting a computer." }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const label = typeof body?.label === "string" ? body.label.trim().slice(0, 60) || "Computer" : "Computer";
  const challenge = typeof body?.challenge === "string" ? body.challenge : "";
  const { data, error } = await supabase.rpc("create_sync_code", { p_label: label, p_challenge: challenge });
  if (error || typeof data !== "string") {
    const known = error?.code === "22023" || error?.code === "54000";
    return NextResponse.json(
      { error: known ? error.message : "Could not connect this computer. Try again." },
      { status: known ? 400 : 500 }
    );
  }

  return NextResponse.json({ code: data }, { headers: { "Cache-Control": "private, no-store" } });
}
