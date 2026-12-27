import { redirect } from "next/navigation";
import { AuthForm, type AuthMode } from "@/components/AuthForm";
import { pageMeta } from "@/lib/seo";
import { getCurrentSupabaseUser } from "@/lib/supabase/server";

export const metadata = pageMeta({
  title: "Sign in",
  description:
    "Create your free aitokenmaxxing account or sign in. Sync your AI coding tokens, follow friends and see where you rank.",
  path: "/login",
});

/** Only same-site paths. Parse rather than pattern-match: "/\t/host" resolves to another site. */
function sameSite(next: string | undefined) {
  // Connecting a computer comes first. That page passes people who already post on to their profile.
  if (!next) return "/connect?first=1";
  try {
    const base = "https://same.site";
    const target = new URL(next, base);
    return next.startsWith("/") && target.origin === base ? `${target.pathname}${target.search}${target.hash}` : "/profile";
  } catch {
    return "/profile";
  }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const join = typeof params.join === "string" ? params.join : undefined;
  const next = sameSite(typeof params.next === "string" ? params.next : undefined);
  const mode: AuthMode = params.mode === "sign-in" ? "sign-in" : params.mode === "forgot" ? "forgot" : "sign-up";
  const errorCode = typeof params.error === "string" ? params.error : undefined;
  const initialError = errorCode
    ? errorCode === "auth-confirmation-failed"
      ? "That confirmation link is invalid or has expired."
      : "Authentication could not be completed. Please try again."
    : undefined;

  // Someone already signed in (a "Start burning" click from the home page, say) goes straight on
  // instead of seeing a sign-up form. Invite links still show the form so the invite is claimed.
  if (!join && !initialError) {
    const user = await getCurrentSupabaseUser().catch(() => null);
    if (user) redirect(next);
  }

  return <AuthForm joinCode={join} next={next} initialMode={mode} initialError={initialError} />;
}
