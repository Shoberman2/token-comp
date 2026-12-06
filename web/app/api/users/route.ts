import { NextResponse } from "next/server";
import { readViewer } from "@/lib/read-viewer";
import { searchUsers } from "@/lib/social";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") || "";
  const { supabase, denied } = await readViewer(req);
  if (denied) return denied;
  return NextResponse.json({ users: await searchUsers(q, 20, supabase) });
}
