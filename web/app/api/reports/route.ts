import { NextResponse } from "next/server";
import { targetId } from "@/lib/moderation";
import { getAuthenticatedRequest } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const { supabase, user } = await getAuthenticatedRequest(request);
  if (!supabase || !user) {
    return NextResponse.json({ error: "Sign in to report a post or profile." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const burnId = targetId(body?.burnId);
  const userId = targetId(body?.userId);
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if ((!burnId && !userId) || (burnId && userId) || !reason || reason.length > 500) {
    return NextResponse.json({ error: "Choose a post or profile and enter a reason up to 500 characters." }, { status: 400 });
  }
  if (userId === user.id) {
    return NextResponse.json({ error: "You can’t report your own profile." }, { status: 400 });
  }

  const { error } = await supabase.from("reports").insert({
    reporter_id: user.id,
    burn_id: burnId,
    reported_user_id: userId,
    reason,
  });
  if (error?.code === "42501" || error?.code === "23503") {
    return NextResponse.json({ error: "You can only report another person’s visible post or profile." }, { status: 404 });
  }
  if (error && error.code !== "23505") {
    return NextResponse.json({ error: "Could not send your report. Try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
