"use client";

import { timeAgo } from "@/lib/format";
import { useHydrated } from "@/lib/use-hydrated";

/** "2h". The server's answer can be a moment old, so the browser writes its own over it. */
export function Ago({ at }: { at: string }) {
  return (
    <span key={String(useHydrated())} suppressHydrationWarning>
      {timeAgo(at)}
    </span>
  );
}
