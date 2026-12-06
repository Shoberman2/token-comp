import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Starts "Continue with GitHub" for the iPhone app. The app opens this URL in an
 * ASWebAuthenticationSession; GitHub returns to /auth/mobile/callback, which hands
 * the session back to the app on the burnt:// scheme. The PKCE verifier rides in a
 * cookie that only that browser session sees.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.redirect("burnt://auth-callback#error=Accounts%20are%20not%20configured.");

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: {
      redirectTo: new URL("/auth/mobile/callback", url.origin).toString(),
      skipBrowserRedirect: true,
    },
  });

  if (error || !data.url) {
    const message = encodeURIComponent(error?.message || "Could not reach GitHub.");
    return NextResponse.redirect(`burnt://auth-callback#error=${message}`);
  }

  return NextResponse.redirect(data.url);
}
