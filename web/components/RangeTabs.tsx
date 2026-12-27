"use client";

import { motion } from "motion/react";
import { RANGES, type Range } from "@/lib/types";

export function RangeTabs({
  value,
  onChange,
}: {
  value: Range;
  onChange: (r: Range) => void;
}) {
  return (
    <div role="tablist" aria-label="Time range" className="flex w-full rounded-full bg-panel-2 p-1 sm:w-auto">
      {RANGES.map((r) => {
        const active = r.key === value;
        return (
          <button
            key={r.key}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(r.key)}
            className={`relative h-10 flex-1 rounded-full whitespace-nowrap px-1 text-center text-[15px] font-semibold transition-colors sm:flex-none sm:px-5 ${
              active ? "text-ink" : "text-fog hover:text-bone"
            }`}
          >
            {active && (
              <motion.span
                layoutId="range-pill"
                className="absolute inset-0 rounded-full bg-bone"
                transition={{ type: "spring", stiffness: 380, damping: 32 }}
              />
            )}
            <span className="relative z-10">{r.label}</span>
          </button>
        );
      })}
    </div>
  );
}
