"use client";

import { useState } from "react";
import { CopyCommand } from "./CopyCommand";

type Status = "idle" | "connecting" | "sent" | "show-code";

export function ConnectComputer({
  port,
  state,
  challenge,
  name,
}: {
  port: number | null;
  state: string | null;
  challenge: string | null;
  name: string;
}) {
  const [status, setStatus] = useState<Status>("idle");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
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
    await navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
  }

  return (
    <div className="glass flex flex-col gap-5 rounded-card p-5">
      <div className="flex flex-col gap-3 text-sm">
        <p className="text-bone">
          <span className="font-semibold">Sent:</span>{" "}
          <span className="text-fog">each day&apos;s token totals, the models used, and the estimated API cost.</span>
        </p>
        <p className="text-bone">
          <span className="font-semibold">Never sent:</span>{" "}
          <span className="text-fog">prompts, code, file names or project names.</span>
        </p>
        <p className="text-fog">Each synced day becomes one post on your profile, updated every time you sync.</p>
      </div>

      {!challenge ? (
        <div className="flex flex-col gap-3">
          <p className="text-[16px] text-fog">
            Run this in the terminal of the computer you want to connect. It opens this page again with a Connect button.
          </p>
          <CopyCommand command="npx aitokenmaxxing@latest login" />
        </div>
      ) : status === "show-code" ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-fog">Paste this code into the terminal or AI agent that asked for it. It works once, within 10 minutes.</p>
          <code className="break-all rounded-2xl bg-panel-2 px-5 py-4 font-mono text-[15px] text-bone">
            {code}
          </code>
          <button
            type="button"
            onClick={copy}
            className="btn btn-primary btn-md"
          >
            {copied ? "Copied" : "Copy code"}
          </button>
        </div>
      ) : status === "sent" ? (
        <p className="text-sm text-fog">Connected. Go back to your terminal.</p>
      ) : (
        <button
          type="button"
          onClick={connect}
          disabled={status === "connecting"}
          className="btn btn-primary btn-md h-auto! min-h-11 py-3! leading-snug! whitespace-normal! [overflow-wrap:anywhere]"
        >
          {status === "connecting" ? "Connecting…" : `Connect ${name}`}
        </button>
      )}

      {error ? <p className="text-sm text-red-400">{error}</p> : null}
    </div>
  );
}
