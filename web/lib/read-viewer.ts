import { NextResponse } from "next/server";
import { createServerSupabaseClient, getAuthenticatedRequest } from "./supabase/server";

/** Keep native reads scoped to the bearer token and let the app refresh on 401. */
export async function readViewer(request: Request, resolveCookieUser = false) {
  const hasBearer = request.headers.has("authorization");
  const { supabase, user } = hasBearer || resolveCookieUser
    ? await getAuthenticatedRequest(request)
    : { supabase: await createServerSupabaseClient(), user: null };

  const denied = hasBearer && !user
    ? NextResponse.json({ error: "Your session has expired. Please sign in again." }, { status: 401 })
    : null;
  return { supabase, user, denied };
}
