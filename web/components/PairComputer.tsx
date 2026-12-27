"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { copyText } from "@/lib/copy";
import styles from "./pair-computer.module.css";

const CHECK_EVERY_MS = 2500;
// An open tab stops asking after this long. Coming back to it starts again.
const CHECK_FOR_MS = 15 * 60_000;
// A code lasts an hour. The page stops offering it a little earlier, unless someone copied it late:
// they are about to run it, so then it stays for the whole hour.
const OLD_AFTER_MS = 55 * 60_000;
const LATE_COPY_MS = 50 * 60_000;
const GONE_AFTER_MS = 60 * 60_000;

type Pair = { id: string; code: string; made: number };
type Status = { expired: boolean; computer: string | null; posted: boolean };

function isOld({ made }: Pair, copiedAt: number) {
  const age = Date.now() - made;
  return age > GONE_AFTER_MS || (age > OLD_AFTER_MS && copiedAt - made < LATE_COPY_MS);
}

/**
 * The one thing to do after signing up: paste a command that already knows the account. The page
 * watches for the computer and moves on by itself, so nobody has to come back and press anything.
 */
export function PairComputer() {
  const router = useRouter();
  const [pair, setPair] = useState<Pair | null>(null);
  const [computer, setComputer] = useState<string | null>(null);
  const [posted, setPosted] = useState(false);
  const [copied, setCopied] = useState({ command: "", result: "" });
  const [error, setError] = useState("");
  const shown = useRef<HTMLElement>(null);

  const newCode = useCallback(async () => {
    setPair(null); // an old command must not be copied while the new one is on its way
    setError("");
    const made = Date.now(); // before asking, so the page never counts longer than the server
    const res = await fetch("/api/sync/pair", { method: "POST" }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (res?.ok && data?.code) setPair({ id: data.id, code: data.code, made });
    else setError(data?.error || "Could not make your command.");
  }, []);

  useEffect(() => {
    // The code comes from the server, so it can only arrive after the page does.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void newCode();
  }, [newCode]);

  const watch = useRef(() => {});
  const copiedAt = useRef(0);
  useEffect(() => {
    if (!pair || posted) return;
    const { id } = pair;
    let timer = 0;
    let asking = false;
    let done = false;
    let connected = false;
    let hereUntil = 0; // someone copied the command or came back to the tab
    let until = Date.now() + CHECK_FOR_MS;

    async function check() {
      window.clearTimeout(timer);
      if (asking || done || document.hidden) return;
      asking = true;
      const res = await fetch(`/api/sync/pair?id=${id}`).catch(() => null);
      const status: Status | null = res?.ok ? await res.json().catch(() => null) : null;
      asking = false;
      if (done) return;
      if (res?.status === 401) return stop("You're signed out. Reload this page to sign in again.");
      if (status?.computer) {
        connected = true;
        setComputer(status.computer);
      }
      if (status?.posted) return setPosted(true);
      // The answer comes first: the code may have been used while nobody looked. If it wasn't, someone
      // who is here gets a new one. An empty room gets a button, or it would go on forever.
      if (!connected && (status?.expired || isOld(pair!, copiedAt.current))) {
        if (Date.now() > hereUntil) return stop("That command has expired.");
        if (status) {
          done = true;
          return void newCode();
        }
      }
      if (Date.now() < until) timer = window.setTimeout(check, CHECK_EVERY_MS);
    }
    function stop(why: string) {
      done = true;
      setPair(null);
      setComputer(null);
      setError(why);
    }
    function back() {
      until = hereUntil = Date.now() + CHECK_FOR_MS;
      void check();
    }

    watch.current = back;
    timer = window.setTimeout(check, CHECK_EVERY_MS);
    const old = window.setTimeout(check, OLD_AFTER_MS + 1000);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      done = true;
      window.clearTimeout(timer);
      window.clearTimeout(old);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, [pair, posted, newCode]);

  useEffect(() => {
    if (!posted) return;
    const timer = window.setTimeout(() => router.replace("/profile"), 1200);
    return () => window.clearTimeout(timer);
  }, [posted, router]);

  const command = pair ? `npx -y aitokenmaxxing@latest ${pair.code}` : "";

  async function copy() {
    if (!pair) return;
    // The computer may have slept through the hour. The page then asks, and gets a new one.
    if (isOld(pair, copiedAt.current)) return watch.current();
    copiedAt.current = Date.now();
    watch.current();
    const result = await copyText(command, shown.current);
    setCopied({ command, result });
    window.setTimeout(() => setCopied({ command: "", result: "" }), result === "Copied" ? 1600 : 6000);
  }

  const copyResult = copied.command === command ? copied.result : "";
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
            Get a new command
          </button>
        </div>
      ) : (
        <>
          <div className={styles.command}>
            <code ref={shown} className="select-all text-balance font-mono max-[440px]:max-w-[30ch]">
              {command || <span className="font-sans tracking-normal text-fog">Making your command…</span>}
            </code>
            <button type="button" onClick={copy} disabled={!pair} className="btn btn-primary btn-lg">
              {copyResult || "Copy command"}
            </button>
            <span className="sr-only" role="status">{copyResult}</span>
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
