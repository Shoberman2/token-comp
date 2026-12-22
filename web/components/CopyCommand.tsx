"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyCommand({
  // @latest because npx prefers a copy already installed, and versions before 0.3.0 post without asking.
  command = "npx aitokenmaxxing@latest sync",
  onPanel = false,
  wrap = false,
  prompt = false,
}: {
  command?: string;
  onPanel?: boolean;
  /** Show a long command in full, across lines, instead of cutting it off. */
  wrap?: boolean;
  /** A sentence to paste into an agent rather than a command: shown in full, with no "$". */
  prompt?: boolean;
}) {
  const full = wrap || prompt;
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked; the command is still selectable */
    }
  }

  return (
    <div
      className={`flex w-full items-center gap-2 py-1.5 pl-5 pr-1.5 ${full ? "rounded-[22px]" : "rounded-full"} ${
        full ? "max-w-xl" : "max-w-[29rem]"
      } ${onPanel ? "lit bg-panel" : "bg-panel-2"}`}
    >
      <code
        className={`min-w-0 flex-1 select-all text-left font-mono text-[14px] text-bone sm:text-[15px] ${
          full ? "whitespace-normal break-words py-1.5" : "max-sm:break-words max-sm:py-1.5 sm:truncate"
        }`}
      >
        {prompt ? null : <span className="select-none text-dim max-sm:hidden">$ </span>}
        {command}
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Copied" : `Copy ${command}`}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-fog transition hover:bg-ash hover:text-bone"
      >
        {copied ? <Check size={17} /> : <Copy size={17} />}
      </button>
      <span className="sr-only" role="status">{copied ? "Copied to clipboard" : ""}</span>
    </div>
  );
}
