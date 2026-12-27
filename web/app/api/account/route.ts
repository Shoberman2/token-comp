import { NextResponse } from "next/server";
import { removeAccountUploads } from "@/lib/storage";
import { getAuthenticatedRequest } from "@/lib/supabase/server";

export async function DELETE(request: Request) {
  const { supabase, user } = await getAuthenticatedRequest(request, { mayEnd: true });
  if (!supabase || !user) {
    return NextResponse.json({ error: "Sign in to delete your account." }, { status: 401 });
  }

  try {
    await removeAccountUploads(user.id, supabase);
  } catch {
    return NextResponse.json({ error: "Could not remove your uploaded files. Try again." }, { status: 502 });
  }

  const { error } = await supabase.rpc("delete_my_account");
  if (error?.code === "23514") {
    return NextResponse.json({ error: "Some uploads are still present. Finish any uploads and try again." }, { status: 409 });
  }
  if (error) {
    return NextResponse.json({ error: "Could not delete your account. Try again." }, { status: 500 });
  }

  await supabase.auth.signOut({ scope: "local" });
  return NextResponse.json({ ok: true });
}
