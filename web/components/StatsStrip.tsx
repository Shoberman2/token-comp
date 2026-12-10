"use client";

import { useEffect, useState } from "react";
import { Counter } from "./Counter";

type Stats = { burned: number; posts: number; burners: number };

export function StatsStrip() {
  const [s, setS] = useState<Stats | null>(null);

  useEffect(() => {
    fetch("/api/stats")
      .then((r) => r.json())
      .then(setS)
      .catch(() => {});
  }, []);

  const items: [string, number][] = [
    ["tokens burned", s?.burned ?? 0],
    ["burners", s?.burners ?? 0],
    ["burns posted", s?.posts ?? 0],
  ];

  return (
    <div className="grid grid-cols-3 gap-4 rounded-[24px] bg-panel-2 px-4 py-6 sm:px-8">
      {items.map(([label, value]) => (
        <div key={label} className="flex flex-col items-center gap-1.5 text-center">
          <div className="font-display text-[26px] font-bold leading-none tracking-tight tabular md:text-[34px]">
            <Counter value={value} />
          </div>
          <div className="text-[14px] text-fog md:text-[15px]">{label}</div>
        </div>
      ))}
    </div>
  );
}
