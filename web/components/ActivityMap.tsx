import { compact } from "@/lib/format";
import { dayKey, dayNumber } from "@/lib/usage";

const WEEKS = 26;
const LEVELS = ["bg-ash", "bg-bone/20", "bg-bone/40", "bg-bone/65", "bg-bone"];

function shortDate(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** The last 26 full weeks, a square a day, Sunday first and ending with this week. */
export function ActivityMap({ days, today }: { days: { day: string; tokens: number }[]; today: string }) {
  // For someone east of here the newest day may not have begun on this clock.
  const end = Math.max(dayNumber(today), ...days.map((d) => dayNumber(d.day)));
  const start = end - new Date(`${dayKey(end)}T00:00:00Z`).getUTCDay() - (WEEKS - 1) * 7;
  const byDay = new Map(days.map((d) => [d.day, d.tokens]));
  const heat = Array.from({ length: end - start + 1 }, (_, i) => ({ day: dayKey(start + i), tokens: byDay.get(dayKey(start + i)) ?? 0 }));
  const values = heat.map((h) => h.tokens).filter((t) => t > 0).sort((a, b) => a - b);
  const q = (p: number) => values[Math.min(values.length - 1, Math.floor(p * values.length))] ?? 0;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  const level = (t: number) => (t <= 0 ? 0 : t <= cuts[0] ? 1 : t <= cuts[1] ? 2 : t <= cuts[2] ? 3 : 4);
  const active = values.length;

  return (
    <figure className="flex min-w-0 flex-col gap-3">
      <div
        className="grid grid-flow-col grid-rows-7 gap-[3px] sm:gap-1"
        style={{ gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 1fr))` }}
        role="img"
        aria-label={`Activity over the last ${WEEKS} weeks: ${active} day${active === 1 ? "" : "s"} synced`}
      >
        {heat.map((h) => (
          <div
            key={h.day}
            title={`${shortDate(h.day)}: ${h.tokens > 0 ? `${compact(h.tokens)} tokens` : "nothing synced"}`}
            className={`aspect-square rounded-[3px] ${LEVELS[level(h.tokens)]}`}
          />
        ))}
      </div>
      <figcaption className="flex items-center justify-between text-[15px] text-fog">
        <span>
          {active} day{active === 1 ? "" : "s"} synced
        </span>
        <span className="flex items-center gap-1.5" aria-hidden>
          Less
          {LEVELS.map((c) => (
            <span key={c} className={`h-3 w-3 rounded-[3px] ${c}`} />
          ))}
          More
        </span>
      </figcaption>
    </figure>
  );
}
