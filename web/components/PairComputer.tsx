"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./pair-computer.module.css";

const CHECK_EVERY_MS = 2500;
// An open tab stops asking after this long. Coming back to it starts again.
const CHECK_FOR_MS = 15 * 60_000;
// A code lasts an hour. An open page swaps it earlier, so the button never copies a dead one.
const RENEW_AFTER_MS = 55 * 60_000;

type Pair = { id: string; code: string };
type Status = { expired: boolean; computer: string | null; posted: boolean };

/**
 * The one thing to do after signing up: paste a command that already knows the account. The page
 * watches for the computer and moves on by itself, so nobody has to come back and press anything.
 */
export function PairComputer() {
  const router = useRouter();
  const [pair, setPair] = useState<Pair | null>(null);
  const [computer, setComputer] = useState<string | null>(null);
  const [posted, setPosted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const newCode = useCallback(async () => {
    try {
      const res = await fetch("/api/sync/pair", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.code) throw new Error(data.error);
      setPair({ id: data.id, code: data.code });
      setError("");
    } catch (e) {
      setPair(null);
      setError((e instanceof Error && e.message) || "Could not make your command. Try again.");
    }
  }, []);

  useEffect(() => {
    // The code comes from the server, so it can only arrive after the page does.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void newCode();
  }, [newCode]);

  const id = pair?.id;
  const watch = useRef(() => {});
  useEffect(() => {
    if (!id || posted) return;
    const made = Date.now();
    let timer = 0;
    let asking = false;
    let done = false;
    let connected = false;
    let until = Date.now() + CHECK_FOR_MS;

    async function check() {
      window.clearTimeout(timer);
      if (asking || done || document.hidden) return;
      asking = true;
      const res = await fetch(`/api/sync/pair?id=${id}`).catch(() => null);
      const status: Status | null = res?.ok ? await res.json().catch(() => null) : null;
      asking = false;
      if (done) return;
      if (res?.status === 401) {
        done = true;
        setPair(null);
        setError("You're signed out. Reload this page to sign in again.");
        return;
      }
      if (status?.computer) {
        connected = true;
        setComputer(status.computer);
      }
      if (status?.posted) return setPosted(true);
      if (status?.expired) return renew();
      if (Date.now() < until) timer = window.setTimeout(check, CHECK_EVERY_MS);
    }
    // A computer that did connect stays connected, so only an unused code is replaced.
    function renew() {
      if (done) return;
      done = true;
      if (!connected) void newCode();
    }
    function back() {
      if (document.hidden) return;
      if (Date.now() - made > RENEW_AFTER_MS) return renew();
      until = Date.now() + CHECK_FOR_MS;
      void check();
    }

    watch.current = back;
    timer = window.setTimeout(check, CHECK_EVERY_MS);
    const old = window.setTimeout(back, RENEW_AFTER_MS + 1000);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      done = true;
      window.clearTimeout(timer);
      window.clearTimeout(old);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, [id, posted, newCode]);

  useEffect(() => {
    if (!posted) return;
    const timer = window.setTimeout(() => router.replace("/profile"), 1200);
    return () => window.clearTimeout(timer);
  }, [posted, router]);

  const command = pair ? `npx -y aitokenmaxxing@latest ${pair.code}` : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      watch.current(); // they are about to run it
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked; the command is still selectable */
    }
  }

  const title = posted ? "You're In" : computer ? "Review Your Totals" : "Connect Your Computer";

  return (
    <div className={styles.screen}>
      <div aria-live="polite">
        <h1 className={styles.title}>
          <span key={title} className={`block ${styles.arrive}`}>{title}</span>
        </h1>
        {posted ? (
          <p className={styles.lead}>Your totals are posted. Opening your profile.</p>
        ) : computer ? (
          <div className={styles.arrive}>
            <p className={styles.lead}>
              <strong className="font-semibold text-bone">{computer}</strong> is connected.
            </p>
            <p className="mt-2 text-balance text-fog">Reading your logs can take a few minutes the first time.</p>
            <p className="mx-auto mt-9 max-w-lg text-balance text-[19px] leading-loose sm:text-[21px]">
              Nothing posts until you press&nbsp;
              <kbd className="rounded-lg bg-panel-2 px-3 py-1 font-sans font-semibold shadow-[0_2px_0_var(--smoke)]">Enter</kbd>{" "}
              in your terminal or confirm with your coding agent.
            </p>
          </div>
        ) : error ? null : (
          <p className={styles.lead}>
            Paste this into your <span className="sm:hidden">computer’s </span>terminal and press{" "}
            <strong className="font-semibold text-bone">Enter</strong>.
          </p>
        )}
      </div>

      {posted ? null : computer ? (
        <Link href="/profile" className="btn btn-quiet btn-lg mt-8">
          Go to your profile
        </Link>
      ) : error ? (
        <div className="mt-5 flex flex-col items-center gap-7">
          <p role="alert" className="text-balance text-lg text-fog">{error.replace(/ Try again\.$/, "")}</p>
          <button type="button" onClick={() => void newCode()} className="btn btn-primary btn-lg">
            Try again
          </button>
        </div>
      ) : (
        <>
          <div className={styles.command}>
            <code className="select-all text-balance font-mono max-[440px]:max-w-[30ch]">
              {command || <span className="font-sans tracking-normal text-fog">Making your command…</span>}
            </code>
            <button type="button" onClick={copy} disabled={!pair} className="btn btn-primary btn-lg">
              {copied ? "Copied" : "Copy command"}
            </button>
            <span className="sr-only" role="status">{copied ? "Copied to clipboard" : ""}</span>
          </div>
          <p className="mt-4 text-balance text-fog sm:mt-5">
            Or paste it into Claude Code, Codex or another coding agent.
          </p>

          <div className="mt-7 flex flex-col gap-1 text-balance text-fog sm:mt-14 sm:gap-2">
            <p><strong className="font-semibold text-bone">Sends</strong> daily token totals, models used and estimated costs.</p>
            <p><strong className="font-semibold text-bone">Never sends</strong> prompts, code, file names or project names.</p>
          </div>
          <details className="faq group mt-3 max-w-md sm:mt-4">
            <summary className="mx-auto flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 font-semibold">
              npx not found?
              <span aria-hidden="true" className="relative size-3">
                <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-current" />
                <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rotate-90 rounded-full bg-current transition-transform group-open:rotate-0" />
              </span>
            </summary>
            <p className="text-balance leading-relaxed text-fog sm:mt-1">
              Install{" "}
              <a href="https://nodejs.org/en/download" target="_blank" rel="noreferrer" className="font-medium text-bone underline underline-offset-4">
                Node.js
              </a>
              , open a new terminal and paste the command again.
            </p>
          </details>
        </>
      )}
    </div>
  );
}
