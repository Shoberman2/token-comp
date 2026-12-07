import Link from "next/link";
import { Avatar } from "./Avatar";
import { compact } from "@/lib/format";
import type { WeekSnapshot } from "@/lib/insights";

/**
 * The last seven days across everyone who syncs: who burned the most, on which models, and the
 * biggest single day. Real data only; sections hide when there isn't enough to show.
 */
export function LiveBoard({ snapshot }: { snapshot: WeekSnapshot }) {
  const s = snapshot;
  const showLeaders = s.leaders.length >= 3;

  return (
    <div className="bleed grid gap-6 text-left md:grid-cols-2">
      <div className="glass flex flex-col gap-5 rounded-card p-5 sm:p-6">
        {showLeaders ? (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-display text-lg font-bold">Top burners</h3>
              <Link href="/leaderboard" className="text-sm font-semibold text-fog underline underline-offset-4 hover:text-bone">
                Full leaderboard
              </Link>
            </div>
            <ol className="flex flex-col gap-3.5">
              {s.leaders.map((l, i) => (
                <li key={l.handle}>
                  <Link href={`/u/${l.handle}`} className="flex items-center gap-3">
                    <span className="w-5 shrink-0 text-right font-display text-sm font-bold text-fog tabular">{i + 1}</span>
                    <Avatar name={l.displayName} handle={l.handle} src={l.avatarUrl} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-bone">{l.displayName}</span>
                      <span className="block truncate text-sm text-fog">{l.topModel ?? `@${l.handle}`}</span>
                    </span>
                    <span className="font-display text-[17px] font-bold tabular">{compact(l.tokens)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <>
            <h3 className="font-display text-lg font-bold">What Everyone&apos;s Burning</h3>
            <ModelBars rows={s.models} />
          </>
        )}
      </div>

      <div className="glass flex flex-col gap-5 rounded-card p-5 sm:p-6">
        {showLeaders ? (
          <>
            <h3 className="font-display text-lg font-bold">What Everyone&apos;s Burning</h3>
            <ModelBars rows={s.models} />
          </>
        ) : s.showcase ? (
          <>
            <div>
              <h3 className="font-display text-lg font-bold">Biggest Day This Week</h3>
              <p className="mt-1 text-[15px] text-fog">
                <Link href={`/u/${s.showcase.handle}`} className="font-semibold text-bone underline underline-offset-4">
                  {s.showcase.displayName}
                </Link>{" "}
                burned {compact(s.showcase.tokens)} tokens in one day.
              </p>
            </div>
            <Link href={`/b/${s.showcase.id}`} className="block overflow-hidden rounded-[12px] lit">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={s.showcase.imageUrl}
                alt={`${s.showcase.displayName}'s tools and models on their biggest day`}
                className="aspect-[4/3] w-full object-cover object-center"
                loading="lazy"
              />
            </Link>
          </>
        ) : (
          <ToolBars rows={s.tools} />
        )}
      </div>
    </div>
  );
}

function ModelBars({ rows }: { rows: WeekSnapshot["models"] }) {
  return (
    <ul className="flex flex-col gap-3.5">
      {rows.map((r) => (
        <li key={r.name} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3 text-[15px]">
            <span className="truncate font-semibold text-bone">{r.name}</span>
            <span className="shrink-0 text-sm text-fog tabular">
              {compact(r.tokens)} · {Math.round(r.share * 100)}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-panel-2" aria-hidden>
            <div className="h-2 rounded-full bg-bone" style={{ width: `${Math.max(2, r.share * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function ToolBars({ rows }: { rows: WeekSnapshot["tools"] }) {
  return (
    <>
      <h3 className="font-display text-lg font-bold">Top Tools</h3>
      <ModelBars rows={rows} />
    </>
  );
}
