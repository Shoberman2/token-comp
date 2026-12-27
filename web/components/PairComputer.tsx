"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useReducedMotion } from "motion/react";
import { compact } from "@/lib/format";
import { copyText } from "@/lib/copy";
import { splitDay, walletCards, type WalletCard, type WalletDay } from "@/lib/wallet";
import { ConnectWallet } from "./ConnectWallet";
import { Counter } from "./Counter";
import wallet from "./connect-wallet.module.css";
import styles from "./pair-computer.module.css";

const CHECK_EVERY_MS = 2500;
// An open tab stops asking after this long. Coming back to it starts again.
const CHECK_FOR_MS = 15 * 60_000;
// A code lasts an hour. The page stops offering it a little earlier, unless someone copied it late:
// they are about to run it, so then it stays for the whole hour.
const OLD_AFTER_MS = 55 * 60_000;
const LATE_COPY_MS = 50 * 60_000;
const GONE_AFTER_MS = 60 * 60_000;
const SHOW_TOTAL_MS = 4500;
const READ_TOTAL_MS = 8000;
const REVIEW = "Nothing posts until you press Enter in your terminal or confirm with your coding agent.";

type Pair = { id: string; code: string; made: number };
type Status = { expired: boolean; computer: string | null; posted: boolean };

function isOld({ made }: Pair, copiedAt: number) {
  const age = Date.now() - made;
  return age > GONE_AFTER_MS || (age > OLD_AFTER_MS && copiedAt - made < LATE_COPY_MS);
}

const overDays = (days: number) => `tokens over ${days} day${days === 1 ? "" : "s"}`;

/**
 * The one thing to do after signing up: paste a command that already knows the account. The page
 * watches for the computer and moves on by itself, so nobody has to come back and press anything.
 */
export function PairComputer({ tools }: { tools: number }) {
  const router = useRouter();
  const [pair, setPair] = useState<Pair | null>(null);
  const [computer, setComputer] = useState<string | null>(null);
  const [posted, setPosted] = useState(false);
  const [total, setTotal] = useState<{ tokens: number; days: number; cards: WalletCard[] } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const still = useReducedMotion();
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

  // Their own models take over the cards, and stay long enough to be seen. If they can't be read in
  // time, the profile shows them anyway.
  useEffect(() => {
    if (!posted) return;
    let here = true;
    let timer = 0;
    async function show() {
      const res = await fetch("/api/usage", { signal: AbortSignal.timeout(READ_TOTAL_MS) }).catch(() => null);
      const usage: { days: WalletDay[] } | null = res?.ok ? await res.json().catch(() => null) : null;
      if (!here) return;
      const tokens = usage?.days.reduce((sum, d) => sum + d.tokens, 0) ?? 0;
      if (usage && tokens) {
        const top = splitDay(tokens, usage.days.flatMap((d) => d.models), 4);
        const models = top.map(([name, tokens]) => ({ name, tokens }));
        setTotal({ tokens, days: usage.days.length, cards: walletCards({ day: "", tokens, models }) });
      }
      setLeaving(true);
      timer = window.setTimeout(() => router.replace("/profile"), SHOW_TOTAL_MS);
    }
    void show();
    return () => {
      here = false;
      window.clearTimeout(timer);
    };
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
  const title = posted ? "You're In" : computer ? "Check Your Terminal" : "Connect Your Computer";

  // Said once per change. The cards and the moving number are for the eyes only.
  const said = leaving
    ? `Posted${total ? ` ${compact(total.tokens)} ${overDays(total.days)}: ${total.cards.map((c) => `${c.name} ${compact(c.tokens)}`).join(", ")}` : ""}. Opening your usage.`
    : posted
      ? ""
      : computer
        ? `${computer} is connected. ${REVIEW}`
        : copyResult;

  return (
    <div className={`below-account ${styles.screen}`}>
      <p className="sr-only" role="status">{said}</p>
      <div>
        <h1 className={styles.title}>
          <span key={title} className={`block ${styles.arrive}`}>{title}</span>
        </h1>
        {error && !computer ? null : (
          <p className={styles.lead}>
            {posted ? (
              "Your wallet is on your Usage page."
            ) : computer ? (
              <>
                <strong className="font-semibold text-bone">{computer}</strong> is connected. Reading your logs can take a few
                minutes the first time.
              </>
            ) : (
              <>
                Paste this into your <span className="sm:hidden">computer’s </span>terminal and press Enter. Claude&nbsp;Code, Codex
                and other coding agents can run it too.
              </>
            )}
          </p>
        )}
      </div>

      <ConnectWallet stage={posted ? "posted" : computer ? "connected" : "ready"} models={total?.cards}>
        {posted ? (
          <>
            <p aria-hidden>
              <span className={`block ${wallet.big}`}>
                {!total ? "Posted" : still ? compact(total.tokens) : <Counter value={total.tokens} />}
              </span>
              {total ? <span className={`mt-2 block text-lg ${wallet.quiet}`}>{overDays(total.days)}</span> : null}
            </p>
            <Link href="/profile" replace className="btn btn-lg">
              See your usage
            </Link>
          </>
        ) : computer ? (
          <>
            <p className="text-balance text-[21px] font-medium leading-snug tracking-[-0.03em] sm:text-2xl">
              Nothing posts until you press{" "}
              <kbd className="rounded-lg bg-white px-2.5 py-0.5 font-sans text-[0.85em] font-semibold text-[#101014]">Enter</kbd> in
              your terminal or confirm with your coding agent.
            </p>
            <Link
              href="/profile"
              replace
              className={`flex min-h-11 shrink-0 items-center justify-center font-semibold underline underline-offset-4 ${wallet.quiet}`}
            >
              Go to your usage
            </Link>
          </>
        ) : error ? (
          <>
            <p role="alert" className="text-balance text-xl font-medium">{error}</p>
            <button type="button" onClick={() => void newCode()} className="btn btn-lg">
              Get a new command
            </button>
          </>
        ) : (
          <>
            <code ref={shown} className="select-all font-mono">
              {command || <span className={`font-sans ${wallet.quiet}`}>Making your command…</span>}
            </code>
            <button type="button" onClick={copy} disabled={!pair} className="btn btn-lg">
              {copyResult || "Copy command"}
            </button>
          </>
        )}
      </ConnectWallet>

      {posted || computer ? null : (
        <div className="mt-8 flex max-w-xl flex-col items-center gap-1 text-balance text-fog">
          <p>
            It reads {tools} coding tools and sends daily token totals, models used and estimated costs. Never prompts, code,
            file names or project names.
          </p>
          <details className="faq group max-w-md">
            <summary className="mx-auto flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 font-semibold text-bone">
              npx not found?
              <span aria-hidden="true" className="relative size-3">
                <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-current" />
                <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rotate-90 rounded-full bg-current transition-transform group-open:rotate-0" />
              </span>
            </summary>
            <p>
              Install{" "}
              <a href="https://nodejs.org/en/download" target="_blank" rel="noreferrer" className="font-medium text-bone underline underline-offset-4">
                Node.js
              </a>
              , open a new terminal and paste the command again.
            </p>
          </details>
          {/* Phones have no other way on from here. */}
          <Link href="/profile" replace className="btn btn-quiet btn-md md:hidden">
            Skip for now
          </Link>
        </div>
      )}
    </div>
  );
}
