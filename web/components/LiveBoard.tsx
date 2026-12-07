import Link from "next/link";
import { Avatar } from "./Avatar";
import { ModelLogo } from "./ModelLogo";
import { ToolTile } from "./ToolLogo";
import { compact } from "@/lib/format";
import type { Share, WeekSnapshot } from "@/lib/insights";

/** A share as a whole percent; a sliver shows as "<1%" rather than "0%". */
function pct(share: number) {
  return share > 0 && share < 0.01 ? "<1%" : `${Math.round(share * 100)}%`;
}

const panel = "glass flex flex-col gap-6 rounded-card p-5 sm:p-7";
const title = "font-display text-lg font-bold tracking-tight";

/**
 * The last seven days across everyone who syncs: who burned the most, on which models, and the
 * biggest single day. Real data only; sections hide when there isn't enough to show.
 */
export function LiveBoard({ snapshot }: { snapshot: WeekSnapshot }) {
  const s = snapshot;
  const showLeaders = s.leaders.length >= 3;

  return (
    <div className="bleed grid gap-6 text-left md:grid-cols-2">
      <div className={panel}>
        {showLeaders ? (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className={title}>Top burners</h3>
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
                      {l.topModel ? (
                        <span className="mt-0.5 flex items-center gap-1.5 text-sm text-fog">
                          <ModelLogo name={l.topModel} size={18} className="rounded-[5px]" />
                          <span className="truncate">{l.topModel}</span>
                        </span>
                      ) : (
                        <span className="block truncate text-sm text-fog">@{l.handle}</span>
                      )}
                    </span>
                    <span className="font-display text-[17px] font-bold tabular">{compact(l.tokens)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <>
            <h3 className={title}>What Everyone&apos;s Burning</h3>
            <ShareBars rows={s.models} kind="model" />
          </>
        )}
      </div>

      <div className={panel}>
        {showLeaders ? (
          <>
            <h3 className={title}>What Everyone&apos;s Burning</h3>
            <ShareBars rows={s.models} kind="model" />
          </>
        ) : s.showcase ? (
          <BiggestDay day={s.showcase} />
        ) : (
          <>
            <h3 className={title}>Top Tools</h3>
            <ShareBars rows={s.tools} kind="tool" />
          </>
        )}
      </div>
    </div>
  );
}

function Logo({ name, kind, size }: { name: string; kind: "model" | "tool"; size: number }) {
  return kind === "model" ? <ModelLogo name={name} size={size} /> : <ToolTile name={name} size={size} />;
}

function ShareBars({ rows, kind }: { rows: Share[]; kind: "model" | "tool" }) {
  return (
    <ul className="flex flex-col gap-4">
      {rows.map((r) => (
        <li key={r.name} className="flex items-center gap-3.5">
          <Logo name={r.name} kind={kind} size={36} />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3 text-[15px]">
              <span className="truncate font-semibold text-bone">{r.name}</span>
              <span className="shrink-0 text-sm text-fog tabular">
                {compact(r.tokens)} · {pct(r.share)}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-panel-2" aria-hidden>
              <div className="h-1.5 rounded-full bg-bone" style={{ width: `${Math.max(2, r.share * 100)}%` }} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function BiggestDay({ day }: { day: NonNullable<WeekSnapshot["showcase"]> }) {
  const date = new Date(`${day.day}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className={title}>Biggest Day This Week</h3>
        <span className="shrink-0 text-sm text-fog">{date}</span>
      </div>

      <div className="flex flex-col gap-4">
        <Link href={`/u/${day.handle}`} className="flex w-fit items-center gap-3">
          <Avatar name={day.displayName} handle={day.handle} src={day.avatarUrl} size={40} />
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold text-bone">{day.displayName}</span>
            <span className="block truncate text-sm text-fog">@{day.handle}</span>
          </span>
        </Link>
        <div>
          <div className="font-display text-[56px] font-bold leading-none tracking-[-0.04em] silver tabular sm:text-[64px]">
            {compact(day.tokens)}
          </div>
          <div className="mt-2 text-[15px] text-fog">tokens in one day</div>
        </div>
      </div>

      {day.tools.length > 0 || day.models.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-2">
          <MiniList label="Tools" rows={day.tools} kind="tool" />
          <MiniList label="Models" rows={day.models} kind="model" />
        </div>
      ) : null}

      <Link
        href={`/b/${day.id}`}
        className="w-fit text-sm font-semibold text-fog underline underline-offset-4 transition hover:text-bone"
      >
        See the whole day
      </Link>
    </>
  );
}

function MiniList({ label, rows, kind }: { label: string; rows: Share[]; kind: "model" | "tool" }) {
  if (rows.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <h4 className="text-sm font-semibold text-fog">{label}</h4>
      <ul className="flex flex-col gap-2.5">
        {rows.map((r) => (
          <li key={r.name} className="flex items-center gap-2.5 text-[15px]">
            <Logo name={r.name} kind={kind} size={28} />
            <span className="min-w-0 flex-1 truncate font-medium text-bone">{r.name}</span>
            <span className="shrink-0 text-sm text-fog tabular">{pct(r.share)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
