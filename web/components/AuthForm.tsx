"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { createClient, isBrowserSupabaseConfigured } from "@/lib/supabase/client";

function cleanHandle(value: string) {
  return value.replace(/^@+/, "").replace(/[^a-zA-Z0-9_]/g, "").toLowerCase().slice(0, 24);
}

export function AuthForm({
  joinCode,
  next = "/profile",
  initialError,
}: {
  joinCode?: string;
  next?: string;
  initialError?: string;
}) {
  const [mode, setMode] = useState<"sign-up" | "sign-in" | "forgot">("sign-up");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [handle, setHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [company, setCompany] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [notice, setNotice] = useState<string | null>(null);

  const configured = isBrowserSupabaseConfigured();
  const isSignUp = mode === "sign-up";
  const isForgot = mode === "forgot";
  const canSubmit =
    configured &&
    email.trim() &&
    (isForgot || password.length >= 6) &&
    (!isSignUp || handle.length >= 3) &&
    !busy;
  const title = isSignUp ? "Create your account" : isForgot ? "Reset your password" : "Sign in";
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

  async function continueWithGitHub() {
    if (!configured || busy) return;
    setBusy(true);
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
      setBusy(false);
    }
  }

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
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
              display_name: displayName.trim() || handle,
              company: company.trim() || undefined,
              join_code: joinCode || undefined,
            },
          },
        });

        if (signUpError) throw signUpError;

        if (data.session) {
          window.location.href = cleanedNext;
          return;
        }

        setNotice("Check your email to finish creating the account.");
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
      setError(message.includes("Database error") ? "Could not create the profile. The handle may already be taken." : message);
    } finally {
      setBusy(false);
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
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
      <div>
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-fog">
          {isSignUp
            ? "Your profile, streak, and best-token day stay tied to you everywhere."
            : isForgot
              ? "We’ll email you a secure link to choose a new password."
              : "Welcome back."}
        </p>
      </div>

      {joinCode ? (
        <div className="glass rounded-card px-4 py-3 text-sm text-fog">
          You are joining from invite code <span className="font-mono text-bone">{joinCode}</span>.
        </div>
      ) : null}

      <div className="glass flex flex-col gap-3 rounded-card p-5">
        <Field label="Email">
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            className="lit w-full rounded-(--radius-control) bg-ink/70 px-3 py-3 text-sm outline-none"
          />
        </Field>

        {!isForgot ? (
          <Field label="Password">
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={isSignUp ? "new-password" : "current-password"}
              className="lit w-full rounded-(--radius-control) bg-ink/70 px-3 py-3 text-sm outline-none"
            />
          </Field>
        ) : null}

        {isSignUp ? (
          <>
            <Field label="Handle">
              <div className="lit flex items-center rounded-(--radius-control) bg-ink/70 px-3 py-3">
                <span className="text-fog">@</span>
                <input
                  value={handle}
                  onChange={(event) => setHandle(cleanHandle(event.target.value))}
                  autoComplete="username"
                  className="w-full bg-transparent text-sm outline-none placeholder:text-smoke"
                  placeholder="your_handle"
                />
              </div>
            </Field>

            <Field label="Display name">
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                autoComplete="name"
                className="lit w-full rounded-(--radius-control) bg-ink/70 px-3 py-3 text-sm outline-none"
              />
            </Field>

            <Field label="Company">
              <input
                value={company}
                onChange={(event) => setCompany(event.target.value)}
                autoComplete="organization"
                className="lit w-full rounded-(--radius-control) bg-ink/70 px-3 py-3 text-sm outline-none"
              />
            </Field>
          </>
        ) : null}

        {error ? <p className="rounded-(--radius-control) bg-bone/10 px-3 py-2 text-sm text-bone">{error}</p> : null}
        {notice ? <p className="rounded-(--radius-control) bg-bone/10 px-3 py-2 text-sm text-bone">{notice}</p> : null}
        {isSignUp ? <p className="text-sm text-fog">By creating an account you agree to the <Link href="/terms" className="text-bone underline underline-offset-4">Terms</Link> and <Link href="/privacy" className="text-bone underline underline-offset-4">Privacy Policy</Link></p> : null}

        <button
          type="button"
          disabled={!canSubmit}
          onClick={submit}
          className="inline-flex items-center justify-center gap-2 rounded-(--radius-control) bg-bone px-4 py-3 text-sm font-bold text-ink transition active:scale-[0.99] disabled:opacity-40"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : null}
          {isSignUp ? "Create account" : isForgot ? "Email reset link" : "Sign in"}
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={!configured || busy}
          onClick={continueWithGitHub}
          className="lit inline-flex items-center justify-center gap-2 rounded-(--radius-control) bg-ink/70 px-4 py-3 text-sm font-bold text-bone transition active:scale-[0.99] disabled:opacity-40"
        >
          <GitHubMark />
          Continue with GitHub
        </button>
        {isForgot ? (
          <p className="text-xs text-fog">
            If your GitHub account uses the same email, Continue with GitHub signs you in to this account without a
            password.
          </p>
        ) : null}
      </div>

      <button
        type="button"
        onClick={() => {
          setMode(isSignUp ? "sign-in" : isForgot ? "sign-in" : "sign-up");
          setError(null);
          setNotice(null);
        }}
        className="text-left text-sm font-semibold text-bone underline underline-offset-4"
      >
        {isSignUp
          ? "Already have an account? Sign in"
          : isForgot
            ? "Back to sign in"
            : "Need an account? Create one"}
      </button>

      {mode === "sign-in" ? (
        <button
          type="button"
          onClick={() => {
            setMode("forgot");
            setError(null);
            setNotice(null);
          }}
          className="text-left text-sm text-fog underline underline-offset-4"
        >
          Forgot your password?
        </button>
      ) : null}

      <Link href="/feed" className="text-sm text-fog underline underline-offset-4">
        Back to feed
      </Link>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-dim">{label}</span>
      {children}
    </label>
  );
}

function GitHubMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}
