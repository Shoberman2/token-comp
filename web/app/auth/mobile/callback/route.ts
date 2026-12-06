import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toApp(params: Record<string, string>) {
  // A fragment, so the tokens never reach a server log as a query string.
  const hash = new URLSearchParams(params).toString();
  const response = NextResponse.redirect(`burnt://auth-callback#${hash}`);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/** GitHub's return for the iPhone app: swap the code for a session and give it to the app. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const providerError = url.searchParams.get("error_description") || url.searchParams.get("error");
  if (!code) return toApp({ error: providerError || "GitHub sign-in was cancelled." });

  const supabase = await createServerSupabaseClient();
  if (!supabase) return toApp({ error: "Accounts are not configured." });

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.session) return toApp({ error: error?.message || "GitHub sign-in failed." });

  return toApp({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    expires_at: String(data.session.expires_at ?? ""),
  });
}
