import { compact, usd } from "@/lib/format";
import type { WeekSnapshot } from "@/lib/insights";

/**
 * What every model cost across everyone who synced in the last seven days, at API prices. Real
 * data from synced days; the landing page hides it when there isn't enough to show.
 */
export function SpendBoard({ snapshot }: { snapshot: WeekSnapshot }) {
  const top = snapshot.spend[0]?.cost || 1;

  return (
    <figure className="flex w-full max-w-[880px] flex-col gap-4">
      <div className="flex flex-col gap-8 rounded-[28px] bg-panel-2 p-6 text-left sm:p-10">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
          <div>
            <h3 className="font-display text-xl font-bold tracking-tight">Everyone This Week</h3>
            <div className="mt-3 font-display text-[56px] font-bold leading-none tracking-[-0.04em] silver tabular md:text-[72px]">
              {usd(snapshot.totalCost)}
            </div>
          </div>
          <div className="text-[16px] text-fog tabular sm:pb-1.5">{compact(snapshot.totalTokens)} tokens</div>
        </div>

        <ul className="flex flex-col gap-5">
          {snapshot.spend.map((m) => (
            <li key={m.name} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-4">
                <span className="truncate text-[16px] font-semibold text-bone">{m.name}</span>
                <span className="shrink-0 font-display text-[17px] font-bold tabular">{usd(m.cost)}</span>
              </div>
              <div className="h-2 rounded-full bg-ink" aria-hidden>
                <div className="h-2 rounded-full bg-bone" style={{ width: `${Math.max(2, (m.cost / top) * 100)}%` }} />
              </div>
              <span className="text-[15px] text-fog tabular">{compact(m.tokens)} tokens</span>
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="px-1 text-left text-[16px] leading-relaxed text-fog">
        Everyone on aitokenmaxxing in the last 7 days. Costs are estimates at API prices, not what your plan
        charges.
      </figcaption>
    </figure>
  );
}
