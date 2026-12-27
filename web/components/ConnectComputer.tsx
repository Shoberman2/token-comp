"use client";

import { useRef, useState } from "react";
import { copyText } from "@/lib/copy";
import { ConnectWallet } from "./ConnectWallet";
import wallet from "./connect-wallet.module.css";
import styles from "./pair-computer.module.css";

type Status = "idle" | "connecting" | "sent" | "show-code";

export function ConnectComputer({
  port,
  state,
  challenge,
  name,
  handle,
}: {
  port: number | null;
  state: string | null;
  challenge: string;
  name: string;
  handle?: string;
}) {
  const [status, setStatus] = useState<Status>("idle");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState("");
  const shown = useRef<HTMLElement>(null);
  const [error, setError] = useState("");

  async function connect() {
    setStatus("connecting");
    setError("");
    try {
      const res = await fetch("/api/sync/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: name, challenge }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data.code !== "string") {
        throw new Error(data.error || "Could not connect this computer. Try again.");
      }

      if (port && state) {
        // Hand the one-time code to the command waiting on this computer. Only that command
        // holds the verifier that turns it into a token.
        setStatus("sent");
        const callback = new URL(`http://127.0.0.1:${port}/callback`);
        callback.searchParams.set("state", state);
        callback.searchParams.set("code", data.code);
        window.location.assign(callback.toString());
      } else {
        setCode(data.code);
        setStatus("show-code");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not connect this computer. Try again.");
      setStatus("idle");
    }
  }

  async function copy() {
    setCopied(await copyText(code, shown.current));
  }

  const showingCode = status === "show-code";
  const sent = status === "sent";

  return (
    <div className={styles.screen}>
      <div aria-live="polite">
        <h1 className={styles.title}>
          {showingCode ? "Your Login Code" : sent ? "You’re Connected" : "Connect Your Computer"}
        </h1>
        <p className={styles.lead}>
          {showingCode
            ? "Paste this into the terminal or coding agent that asked for it. It works once, within 10 minutes."
            : sent
              ? "Go back to your terminal."
              : "Each sync updates one post per day with your token totals, models used and estimated API costs."}
        </p>
      </div>

      <ConnectWallet stage={showingCode || sent ? "connected" : "ready"}>
        {showingCode ? (
          <>
            <code ref={shown} className="select-all font-mono">{code}</code>
            <button type="button" onClick={copy} className="btn btn-lg">
              {copied || "Copy code"}
            </button>
          </>
        ) : sent ? (
          <p className="text-2xl font-medium tracking-[-0.03em]">{name} is connected.</p>
        ) : (
          <>
            <p className="text-balance text-[21px] font-medium leading-snug tracking-[-0.03em] sm:text-2xl">
              Allow npx aitokenmaxxing to post your usage to {handle ? `@${handle}` : "your profile"}?
              {error ? <span role="alert" className={`mt-2 block text-base ${wallet.quiet}`}>{error}</span> : null}
            </p>
            <button type="button" onClick={connect} disabled={status === "connecting"} className="btn btn-lg max-w-full">
              <span className="truncate">{status === "connecting" ? "Connecting…" : `Connect ${name}`}</span>
            </button>
          </>
        )}
      </ConnectWallet>

      <p className="mt-8 text-balance text-fog">Never sends prompts, code, file names or project names.</p>
    </div>
  );
}
