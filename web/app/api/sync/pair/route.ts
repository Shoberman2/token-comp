import { NextResponse } from "next/server";
import { getAuthenticatedRequest, isSupabaseConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

// /connect calls this for the code in the command it shows. Whoever runs that command connects
// their computer to this account, so only the signed-in person ever gets it, on this site.
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Accounts are not configured." }, { status: 501 });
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

  const { data, error } = await supabase.rpc("create_pair_code");
  const pair = (data ?? {}) as { id?: string; code?: string };
  if (error || !pair.id || !pair.code) {
    const tooMany = error?.code === "54000";
    return NextResponse.json(
      { error: tooMany ? error.message : "Could not make your command. Try again." },
      { status: tooMany ? 429 : 500 }
    );
  }
  return NextResponse.json({ id: pair.id, code: pair.code }, { headers: NO_STORE });
}

// How it is going with that code. The page asks every few seconds while it waits.
export async function GET(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Accounts are not configured." }, { status: 501 });
  }
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) {
    return NextResponse.json({ error: "Unknown code." }, { status: 400 });
  }
  const { supabase, user } = await getAuthenticatedRequest(request);
  if (!supabase || !user) {
    return NextResponse.json({ error: "Sign in before connecting a computer." }, { status: 401 });
  }

  const { data, error } = await supabase.rpc("pair_code_status", { p_id: id });
  if (error) return NextResponse.json({ error: "Could not check your computer." }, { status: 500 });
  const status = data as { computer: string | null; posted: boolean } | null;
  return NextResponse.json(
    { expired: !status, computer: status?.computer ?? null, posted: status?.posted ?? false },
    { headers: NO_STORE }
  );
}
