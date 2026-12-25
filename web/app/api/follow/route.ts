import { NextResponse } from "next/server";
import { readViewer } from "@/lib/read-viewer";
import { followLists, setFollowByUserId } from "@/lib/social";
import type { ViewerFollowLists } from "@/lib/types";
import { getAuthenticatedRequest, isSupabaseConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Who the signed-in person follows and who follows them. */
export async function GET(req: Request) {
  const { supabase, user, denied } = await readViewer(req, true);
  if (denied) return denied;
  if (!supabase || !user) return NextResponse.json({ error: "Sign in to see your friends." }, { status: 401 });
  const lists: ViewerFollowLists = { ...(await followLists(user.id, supabase)), viewerId: user.id };
  return NextResponse.json(lists, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 501 });
  }

  const { supabase, user } = await getAuthenticatedRequest(req);

  if (!supabase || !user) {
    return NextResponse.json({ error: "Sign in before following people." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const following = String(body.following || "").trim();
  const on = body.on !== false;
  if (!following) {
    return NextResponse.json({ error: "following required" }, { status: 400 });
  }

  if (!(await setFollowByUserId(user.id, following, on, supabase))) {
    return NextResponse.json({ error: "No such user." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, following: on });
}
