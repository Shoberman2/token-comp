"use client";

import { useRef, useState } from "react";
import { copyText } from "@/lib/copy";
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
          {showingCode ? (
            "Paste this into the terminal or coding agent that asked for it."
          ) : sent ? (
            "Go back to your terminal."
          ) : (
            <>
              Allow npx aitokenmaxxing to post your usage to{" "}
              {handle ? <strong className="font-semibold text-bone">@{handle}</strong> : "your profile"}?
            </>
          )}
        </p>
      </div>

      {showingCode ? (
        <>
          <div className={`${styles.command} ${styles.arrive}`}>
            <code ref={shown} className="select-all font-mono max-[420px]:max-w-[18ch]">{code}</code>
            <button type="button" onClick={copy} className="btn btn-primary btn-lg">
              {copied || "Copy code"}
            </button>
          </div>
          <p className="mt-5 text-balance text-fog">Use it once within 10 minutes.</p>
        </>
      ) : sent ? null : (
        <>
          <button
            type="button"
            onClick={connect}
            disabled={status === "connecting"}
            className="btn btn-primary btn-lg mt-8 h-auto min-h-13 min-w-52 max-w-full whitespace-normal py-3 leading-snug"
          >
            {status === "connecting" ? "Connecting…" : `Connect ${name}`}
          </button>
          {error ? <p role="alert" className="mt-4 text-balance">{error}</p> : null}
        </>
      )}

      <div className="mt-10 flex max-w-lg flex-col gap-2 text-balance text-fog sm:mt-14">
        <p>Each sync updates one post per day with your token totals, models used and estimated API costs.</p>
        <p><strong className="font-semibold text-bone">Never sends</strong> prompts, code, file names or project names.</p>
      </div>
    </div>
  );
}
