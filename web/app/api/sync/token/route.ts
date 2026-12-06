import { NextResponse } from "next/server";
import { getAuthenticatedRequest, isSupabaseConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The /connect page calls this when someone approves a computer. The token is returned once
// and handed to the command on that computer.
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Accounts are not configured." }, { status: 501 });
  }
  if (!(request.headers.get("content-type") || "").includes("application/json")) {
    return NextResponse.json({ error: "Send JSON." }, { status: 415 });
  }

  const { supabase, user } = await getAuthenticatedRequest(request);
  if (!supabase || !user) {
    return NextResponse.json({ error: "Sign in before connecting a computer." }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const label = String(body?.label ?? "").trim().slice(0, 60) || "Computer";
  const { data, error } = await supabase.rpc("create_sync_token", { p_label: label });
  if (error || typeof data !== "string") {
    return NextResponse.json({ error: "Could not connect this computer. Try again." }, { status: 500 });
  }

  return NextResponse.json({ token: data }, { headers: { "Cache-Control": "private, no-store" } });
}
