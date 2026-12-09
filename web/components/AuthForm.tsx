"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { TokenMark } from "./Logo";
import { createClient, isBrowserSupabaseConfigured } from "@/lib/supabase/client";

export type AuthMode = "sign-up" | "sign-in" | "forgot";

function cleanHandle(value: string) {
  return value.replace(/^@+/, "").replace(/[^a-zA-Z0-9_]/g, "").toLowerCase().slice(0, 24);
}

const COPY: Record<AuthMode, { title: string; sub: string; connectSub: string; submit: string }> = {
  "sign-up": {
    title: "Create Your Account",
    sub: "Free. Sync your tokens and see where you rank.",
    connectSub: "Then approve this computer to sync your tokens.",
    submit: "Create account",
  },
  "sign-in": {
    title: "Welcome Back",
    sub: "Your feed, streak and friends are waiting.",
    connectSub: "Then approve this computer to sync your tokens.",
    submit: "Sign in",
  },
  forgot: {
    title: "Reset Your Password",
    sub: "We'll email you a link to choose a new one.",
    connectSub: "We'll email you a link to choose a new one.",
    submit: "Email reset link",
  },
};

const field =
  "h-[52px] w-full rounded-[16px] bg-panel-2 px-4 text-[16px] text-bone outline-none transition placeholder:text-dim focus-visible:ring-2 focus-visible:ring-[color:var(--ring)]";

/**
 * Sign up, sign in and password reset on one screen. GitHub comes first because almost everyone
 * here has an account; email asks only for what a profile needs. Display name, company and the
 * rest are set later in profile settings.
 */
export function AuthForm({
  joinCode,
  next = "/profile",
  initialMode = "sign-up",
  initialError,
}: {
  joinCode?: string;
  next?: string;
  initialMode?: AuthMode;
  initialError?: string;
}) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState<"github" | "email" | null>(null);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [notice, setNotice] = useState<string | null>(null);

  const configured = isBrowserSupabaseConfigured();
  const isSignUp = mode === "sign-up";
  const isForgot = mode === "forgot";
  // Only same-site paths. Parse rather than pattern-match: "/\t/host" resolves to another site.
  const cleanedNext = useMemo(() => {
    try {
      const base = "https://same.site";
      const target = new URL(next, base);
      return next.startsWith("/") && target.origin === base ? `${target.pathname}${target.search}${target.hash}` : "/profile";
    } catch {
      return "/profile";
    }
  }, [next]);
  const connecting = cleanedNext.startsWith("/connect");
  const copy = COPY[mode];

  function switchMode(to: AuthMode) {
    setMode(to);
    setError(null);
    setNotice(null);
    // Keep the address in step so a refresh or a shared link opens the same form.
    const url = new URL(window.location.href);
    if (to === "sign-up") url.searchParams.delete("mode");
    else url.searchParams.set("mode", to);
    url.searchParams.delete("error");
    window.history.replaceState(null, "", url);
  }

  async function continueWithGitHub() {
    if (!configured || busy) return;
    setBusy("github");
    setError(null);
    setNotice(null);
    try {
      const supabase = createClient();
      const callback = new URL("/auth/confirm", window.location.origin);
      callback.searchParams.set("next", cleanedNext);
      if (joinCode) callback.searchParams.set("join", joinCode);
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "github",
        options: { redirectTo: callback.toString() },
      });
      if (oauthError) throw oauthError;
      // The browser is now on its way to GitHub.
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not reach GitHub.");
      setBusy(null);
    }
  }

  /** What's missing, in words, instead of a button that silently won't press. */
  function problem(): string | null {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return "Enter your email address.";
    if (!isForgot && !password) return "Enter your password.";
    if (isSignUp && password.length < 6) return "Use at least 6 characters for your password.";
    if (isSignUp && handle.length < 3) return "Pick a handle with at least 3 letters or numbers.";
    return null;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!configured || busy) return;
    const missing = problem();
    if (missing) {
      setError(missing);
      return;
    }
    setBusy("email");
    setError(null);
    setNotice(null);

    try {
      const supabase = createClient();

      if (isForgot) {
        const origin = window.location.origin;
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${origin}/auth/confirm?next=/reset-password`,
        });
        if (resetError) throw resetError;
        setNotice("Check your email for a secure password reset link.");
      } else if (isSignUp) {
        const origin = window.location.origin;
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(cleanedNext)}`,
            data: {
              handle,
              display_name: handle,
              join_code: joinCode || undefined,
            },
          },
        });

        if (signUpError) throw signUpError;

        if (data.session) {
          window.location.href = cleanedNext;
          return;
        }

        setNotice(`We sent a link to ${email.trim()}. Open it on this device to finish creating your account.`);
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (signInError) throw signInError;
        window.location.href = cleanedNext;
        return;
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not continue.";
      setError(
        message.includes("Database error")
          ? "Could not create the profile. The handle may already be taken."
          : /invalid login credentials/i.test(message)
            ? "That email and password don't match. Try again or reset your password."
            : message,
      );
    } finally {
      setBusy(null);
    }
  }

  if (!configured) {
    return (
      <div className="glass mx-auto flex max-w-md flex-col gap-3 rounded-card p-5 text-sm text-fog">
        <h1 className="font-display text-2xl font-bold text-bone">Supabase setup needed</h1>
        <p>Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to enable real accounts.</p>
        <p>Then apply the migration in `supabase/migrations` to create profiles, storage, follows, and model tracking.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[380px] flex-col items-center gap-7 pb-10 pt-6 text-center md:pt-12">
      <TokenMark size={48} />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-[-0.03em]">{copy.title}</h1>
        <p className="text-[16px] leading-relaxed text-fog">{connecting ? copy.connectSub : copy.sub}</p>
        {joinCode ? (
          <p className="text-[16px] leading-relaxed text-fog">
            You&apos;re joining from invite <span className="font-mono text-bone">{joinCode}</span>, so you&apos;ll be
            friends right away.
          </p>
        ) : null}
      </div>

      <div className="flex w-full flex-col items-center gap-4">
          <button
            type="button"
            disabled={busy !== null}
            onClick={continueWithGitHub}
            className="inline-flex h-[52px] w-full items-center justify-center gap-2.5 rounded-(--radius-control) bg-panel-2 text-[16px] font-semibold text-bone transition hover:-translate-y-px hover:bg-ash active:scale-[0.99] disabled:opacity-60"
          >
            {busy === "github" ? <Loader2 size={18} className="animate-spin" /> : <GitHubMark />}
            Continue with GitHub
          </button>
          {isForgot ? (
            <p className="text-[16px] leading-relaxed text-dim">
              If your GitHub account uses the same email, this signs you in without a password. Or reset it by email.
            </p>
          ) : (
            <p className="text-[16px] text-dim">or with email</p>
          )}
        </div>

      <form onSubmit={submit} noValidate className="flex w-full flex-col gap-4 text-left">
        <Field label="Email" htmlFor="auth-email">
          <input
            id="auth-email"
            type="email"
            inputMode="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            className={field}
          />
        </Field>

        {isForgot ? null : (
          <Field label="Password" htmlFor="auth-password" hint={isSignUp ? "At least 6 characters" : undefined}>
            <input
              id="auth-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={isSignUp ? "new-password" : "current-password"}
              className={field}
            />
          </Field>
        )}

        {isSignUp ? (
          <Field label="Handle" htmlFor="auth-handle" hint={`Your profile: aitokenmaxxing.co/u/${handle || "handle"}`}>
            <div className="flex h-[52px] items-center rounded-[16px] bg-panel-2 px-4 transition focus-within:ring-2 focus-within:ring-[color:var(--ring)]">
              <span className="text-[16px] text-fog">@</span>
              <input
                id="auth-handle"
                value={handle}
                onChange={(event) => setHandle(cleanHandle(event.target.value))}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                className="h-full w-full bg-transparent text-[16px] text-bone outline-none placeholder:text-dim"
                placeholder="your_handle"
              />
            </div>
          </Field>
        ) : null}

        {error ? (
          <p role="alert" className="text-[16px] leading-relaxed text-bone">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="text-[16px] leading-relaxed text-bone">
            {notice}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy !== null}
          className="mt-1 inline-flex h-[52px] items-center justify-center gap-2 rounded-(--radius-control) bg-bone text-[16px] font-bold text-ink transition hover:-translate-y-px hover:opacity-90 active:scale-[0.99] disabled:opacity-60"
        >
          {busy === "email" ? <Loader2 size={18} className="animate-spin" /> : null}
          {copy.submit}
        </button>

        {isSignUp ? (
          <p className="text-center text-[16px] leading-relaxed text-fog">
            By continuing you agree to the{" "}
            <Link href="/terms" className="text-bone underline underline-offset-4">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-bone underline underline-offset-4">
              Privacy Policy
            </Link>
            .
          </p>
        ) : null}
      </form>

      <div className="flex flex-col items-center gap-1 text-[16px]">
        {mode === "sign-in" ? (
          <button type="button" onClick={() => switchMode("forgot")} className="min-h-11 text-fog underline-offset-4 hover:text-bone hover:underline">
            Forgot password?
          </button>
        ) : null}
        {isSignUp ? (
          <button type="button" onClick={() => switchMode("sign-in")} className="min-h-11 text-fog">
            Have an account? <span className="font-semibold text-bone underline underline-offset-4">Sign in</span>
          </button>
        ) : isForgot ? (
          <button type="button" onClick={() => switchMode("sign-in")} className="min-h-11 font-semibold text-bone underline underline-offset-4">
            Back to sign in
          </button>
        ) : (
          <button type="button" onClick={() => switchMode("sign-up")} className="min-h-11 text-fog">
            New here? <span className="font-semibold text-bone underline underline-offset-4">Create an account</span>
          </button>
        )}
      </div>
    </div>
  );
}

function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={htmlFor} className="text-[16px] font-semibold text-bone">
        {label}
      </label>
      {children}
      {hint ? <p className="text-[16px] text-dim">{hint}</p> : null}
    </div>
  );
}

function GitHubMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}
