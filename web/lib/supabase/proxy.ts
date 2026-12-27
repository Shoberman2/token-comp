import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabasePublishableKey, supabaseUrl } from "./env";
import { isOutage } from "./outage";
import type { Database } from "./types";

/** Renews the session cookies when needed, and says whether anyone is signed in. */
export async function updateSession(request: NextRequest): Promise<{ response: NextResponse; signedIn: boolean }> {
  if (!supabaseUrl || !supabasePublishableKey) {
    return { response: NextResponse.next({ request }), signedIn: false };
  }

  const before = request.headers.get("cookie") ?? "";
  let renewed = false;
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        renewed = cookiesToSet.some(({ value }) => value);
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
        // Nobody else may be given an answer that carries someone's new session.
        Object.entries(headers ?? {}).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  const { data, error } = await supabase.auth.getClaims();

  // Someone with a session that can't be checked right now is sent to the portal, which checks it itself.
  // Supabase drops the session when it is too busy to renew it. Here they keep it, for the next try.
  if (isOutage(error) && !renewed) {
    request.headers.set("cookie", before);
    return { response: NextResponse.next({ request }), signedIn: true };
  }

  return { response, signedIn: Boolean(data?.claims) || isOutage(error) };
}
