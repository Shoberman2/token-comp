import { NextResponse } from "next/server";
import { targetId } from "@/lib/moderation";
import { getAuthenticatedRequest } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { supabase, user } = await getAuthenticatedRequest(request);
  if (!supabase || !user) {
    return NextResponse.json({ error: "Sign in to see your blocked people." }, { status: 401 });
  }

  const { data, error } = await supabase.rpc("my_blocked_users");
  if (error) {
    return NextResponse.json({ error: "Could not load blocked people. Try again." }, { status: 500 });
  }
  return NextResponse.json({
    blocks: (data ?? []).map(({ id, handle, display_name }) => ({ id, handle, displayName: display_name })),
  });
}

async function changeBlock(request: Request, block: boolean) {
  const { supabase, user } = await getAuthenticatedRequest(request);
  if (!supabase || !user) {
    return NextResponse.json({ error: "Sign in to block or unblock someone." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const userId = targetId(body?.userId);
  if (!userId || userId === user.id) {
    return NextResponse.json({ error: "Choose another person to block or unblock." }, { status: 400 });
  }

  const { error } = block
    ? await supabase.from("blocks").insert({ blocker_id: user.id, blocked_id: userId })
    : await supabase.from("blocks").delete().eq("blocker_id", user.id).eq("blocked_id", userId);

  if (error?.code === "23503") {
    return NextResponse.json({ error: "Profile not found." }, { status: 404 });
  }
  if (error && error.code !== "23505") {
    return NextResponse.json({ error: "Could not update blocked people. Try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export function POST(request: Request) {
  return changeBlock(request, true);
}

export function DELETE(request: Request) {
  return changeBlock(request, false);
}
