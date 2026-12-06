import { NextResponse } from "next/server";
import { readViewer } from "@/lib/read-viewer";
import { friendsFeed } from "@/lib/store";
import { getUserById } from "@/lib/social";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  let handle = new URL(req.url).searchParams.get("handle") || "";

  const { supabase, user, denied } = await readViewer(req, true);
  if (denied) return denied;
  if (!handle && user?.id) {
    handle = (await getUserById(user.id, supabase))?.handle ?? "";
  }

  const { burns, discover } = await friendsFeed(handle, 100, supabase);
  return NextResponse.json({ burns, discover, viewerId: user?.id ?? null });
}
