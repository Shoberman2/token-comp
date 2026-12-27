import { ActivityMap } from "./ActivityMap";
import { compact, withCommas } from "@/lib/format";
import { todayKey, type Insights } from "@/lib/insights";

function shortDate(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function pct(share: number) {
  if (share > 0 && share * 100 < 1) return "<1%";
  return `${(share * 100).toFixed(0)}%`;
}

const inDays = (n: number) => `${withCommas(n)} day${n === 1 ? "" : "s"}`;

/**
 * What everyone sees of someone's synced tokens: the last 7 days, the longest streak, where they rank
 * this month and the days they synced. What they use in all (models, tools, cost) is only added up on
 * their own Usage page. Server-rendered.
 */
export function PublicStats({ insights: i }: { insights: Insights | null }) {
  if (!i) return null;

  const change = i.weekChange;
  const month = i.percentile;

  return (
    <>
      <dl className="grid gap-x-8 gap-y-7 @2xl/page:grid-cols-3">
        <Fact
          label="In the last 7 days"
          value={compact(i.last7)}
          note={change == null ? "tokens" : `tokens, ${change >= 0 ? "up" : "down"} ${pct(Math.abs(change))} on the 7 days before`}
        />
        <Fact label="Longest streak" value={inDays(i.longestStreak)} note={`${inDays(i.activeDays)} synced since ${shortDate(i.firstDay)}`} />
        {month ? (
          <Fact
            label="In the last 30 days"
            value={`#${withCommas(month.people - Math.round(month.value * (month.people - 1)))}`}
            note={`of ${withCommas(month.people)} people, by tokens`}
          />
        ) : null}
      </dl>
      <section aria-labelledby="activity-title" className="flex flex-col gap-5">
        <h2 id="activity-title" className="font-display text-2xl font-bold tracking-tight">
          Last 26 Weeks
        </h2>
        <ActivityMap days={i.heat} today={todayKey()} />
      </section>
    </>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex flex-col">
      <dt className="order-2 mt-1 text-[16px] font-semibold text-bone">{label}</dt>
      <dd className="order-1 font-display text-[32px] font-bold leading-none tracking-[-0.04em] tabular">{value}</dd>
      <dd className="order-3 mt-1 text-[16px] leading-snug text-fog">{note}</dd>
    </div>
  );
}
