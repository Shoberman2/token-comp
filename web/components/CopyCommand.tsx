"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyCommand({
  command = "npx aitokenmaxxing sync",
  onPanel = false,
  wrap = false,
}: {
  command?: string;
  onPanel?: boolean;
  /** For a sentence to paste into an agent: shown in full across lines, with no "$" prompt. */
  wrap?: boolean;
}) {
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
      className={`flex w-full items-center gap-2 rounded-(--radius-control) py-1.5 pl-4 pr-1.5 ${
        wrap ? "max-w-xl" : "max-w-md"
      } ${onPanel ? "lit bg-panel" : "bg-panel-2"}`}
    >
      <code
        className={`min-w-0 flex-1 select-all text-left font-mono text-[14px] text-bone sm:text-[15px] ${
          wrap ? "whitespace-normal break-words py-1.5" : "truncate"
        }`}
      >
        {wrap ? null : <span className="select-none text-dim max-sm:hidden">$ </span>}
        {command}
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Copied" : `Copy ${command}`}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-[8px] text-fog transition hover:bg-ash hover:text-bone"
      >
        {copied ? <Check size={17} /> : <Copy size={17} />}
      </button>
      <span className="sr-only" role="status">{copied ? "Copied to clipboard" : ""}</span>
    </div>
  );
}
