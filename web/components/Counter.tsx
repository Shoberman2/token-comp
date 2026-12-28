"use client";

import { useEffect, useRef } from "react";
import { compact, withCommas } from "@/lib/format";

export function Counter({
  value,
  format = "compact",
  className,
  duration = 1.1,
}: {
  value: number;
  format?: "compact" | "full";
  className?: string;
  duration?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const fmt = format === "full" ? withCommas : compact;

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let frame = 0;
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        seen.disconnect();
        const start = performance.now();
        const step = (now: number) => {
          const t = Math.min(1, Math.max(0, (now - start) / (duration * 1000)));
          node.textContent = fmt(value * (1 - (1 - t) ** 5)); // fast, then settles
          if (t < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
      },
      // Vertical margin only: a narrow number near the left edge must still count as in view.
      { rootMargin: "-40px 0px" },
    );
    seen.observe(node);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value, duration]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <span ref={ref} className={`tabular ${className ?? ""}`}>
      {fmt(0)}
    </span>
  );
}
