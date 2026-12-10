"use client";

import { useEffect, useState } from "react";
import { Flame } from "lucide-react";
import type { Me } from "@/lib/types";

export function StreakChip() {
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => r.json())
      .then((d) => {
        if (typeof d.streak === "number") setMe(d as Me);
      })
      .catch(() => {});
  }, []);

  if (!me || me.streak <= 0) return null;

  return (
    <span
      className={`flex items-center gap-1.5 whitespace-nowrap text-[14px] font-semibold tabular ${
        me.postedToday ? "text-bone" : "text-fog"
      }`}
      title={me.postedToday ? "Streak locked in for today" : "Sync today to keep your streak"}
    >
      <Flame size={15} aria-hidden />
      {me.streak} day{me.streak === 1 ? "" : "s"}
    </span>
  );
}
