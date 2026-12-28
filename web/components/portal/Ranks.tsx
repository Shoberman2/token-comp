"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Flame } from "lucide-react";
import { Ago } from "../Ago";
import { Avatar } from "../Avatar";
import { openInvite } from "../InviteDialog";
import { NudgeButton } from "../NudgeButton";
import { RangeTabs } from "../RangeTabs";
import { compact } from "@/lib/format";
import { during, nextStep, ranked, type Scope } from "@/lib/ranks";
import { useFirst } from "@/lib/use-first";
import { foldArt, palette } from "@/lib/wallet";
import { type Board, type BoardEntry, type Range } from "@/lib/types";
import styles from "../connect-wallet.module.css";

type Loaded = { board: Board | null; failed: boolean };

const titled: Record<Range, string> = { day: "In The Last 24 Hours", week: "In The Last 7 Days", month: "In The Last 30 Days", all: "" };
/** Where to look next when nobody posted in a range. */
const wider: Partial<Record<Range, Range>> = { day: "week", week: "month", month: "all" };
const CARDS = 4;

/** "3 burns · 2h ago", as in how much and how recent. */
function posted(e: BoardEntry) {
  return (
    <>
      {`${e.posts} burn${e.posts === 1 ? "" : "s"}`}
      {e.lastBurnAt ? <> · <Ago at={e.lastBurnAt} /> ago</> : null}
    </>
  );
}

/** `week` is everyone's last 7 days, which the page opens on. The other ranks load when asked for. */
export function Ranks({ week: sent }: { week: Board | null }) {
  const week = useFirst(sent);
  const [scope, setScope] = useState<Scope>("everyone");
  const [range, setRange] = useState<Range>("week");
  const [loaded, setLoaded] = useState<Record<string, Loaded>>(week ? { "everyone:week": { board: week, failed: false } } : {});
  const [attempt, setAttempt] = useState(0);

  // The range asked for, or the next wider one that has people in it.
  let shown = range;
  let current = loaded[`${scope}:${shown}`];
  while (current?.board && !ranked(current.board).length && wider[shown]) {
    shown = wider[shown]!;
    current = loaded[`${scope}:${shown}`];
  }
  const key = `${scope}:${shown}`;
  const missing = !current;

  useEffect(() => {
    if (!missing) return;
    const controller = new AbortController();
    const [scope, range] = key.split(":");
    fetch(`/api/leaderboard?scope=${scope}&range=${range}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        return (await res.json()) as Board;
      })
      .then((board) => setLoaded((all) => ({ ...all, [key]: { board, failed: false } })))
      .catch(() => {
        if (!controller.signal.aborted) setLoaded((all) => ({ ...all, [key]: { board: null, failed: true } }));
      });
    return () => controller.abort();
  }, [key, missing, attempt]);

  function retry() {
    setLoaded({});
    setAttempt((n) => n + 1);
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div role="group" aria-label="Who" className="flex gap-6">
          {(["everyone", "friends"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={scope === s}
              onClick={() => setScope(s)}
              className={`min-h-11 text-[20px] font-semibold tracking-[-0.02em] transition-colors ${
                scope === s ? "text-bone" : "text-fog hover:text-bone"
              }`}
            >
              {s === "everyone" ? "Everyone" : "Friends"}
            </button>
          ))}
        </div>
        <RangeTabs value={range} onChange={setRange} />
      </div>

      {!current ? (
        <div aria-busy aria-label="Loading ranks" className="h-[420px] animate-pulse rounded-[28px] bg-panel-2" />
      ) : current.failed || !current.board ? (
        <div role="alert" className="flex flex-col items-start gap-4 rounded-[28px] bg-panel-2 p-8 text-[17px]">
          The ranks couldn&apos;t be loaded.
          <button type="button" onClick={retry} className="btn btn-primary btn-md">
            Try again
          </button>
        </div>
      ) : (
        <BoardView key={key} board={current.board} scope={scope} asked={range} shown={shown} />
      )}
    </div>
  );
}

function BoardView({ board, scope, asked, shown }: { board: Board; scope: Scope; asked: Range; shown: Range }) {
  const people = ranked(board);
  const waiting = board.entries.filter((e) => e.rank == null && e.handle !== board.me?.handle);
  const first = people.slice(0, CARDS);
  const rest = people.slice(CARDS);
  const top = people[0]?.totalTokens || 1;
  const mine = board.me;

  return (
    <div className="flex flex-col gap-12">
      <div>
        {asked !== shown && people.length ? (
          <p role="status" className="mb-2 text-[17px] text-fog">
            Nobody has synced {during[asked]}. These are the ranks {during[shown]}.
          </p>
        ) : null}
        <div className={`${styles.wallet} mx-0! mt-0! max-w-none!`}>
          {first.length ? (
            <ol className={styles.cards} aria-label={`Top ${first.length} ${during[shown]}`}>
              {/* The leader's card is in front, like the biggest model in the wallet. */}
              {[...first].reverse().map((e, i, all) => {
                const place = all.length - 1 - i;
                const look = palette[3 - place];
                return (
                  <li key={e.handle} className={styles.card} style={{ "--i": i, background: look.paper, color: look.ink } as React.CSSProperties}>
                    <Link href={`/u/${e.handle}`} className={`${styles.face} block`}>
                      <span className={styles.label}>
                        <span className={styles.name}>
                          {e.rank}. {e.handle === mine?.handle ? "You" : e.displayName}
                        </span>
                        <span className={`${styles.tokens} tabular`}>{compact(e.totalTokens)}</span>
                        <span className={styles.more}>{posted(e)}</span>
                      </span>
                      <svg viewBox="0 0 245 225" className={styles.art} aria-hidden>
                        {foldArt(3 - place).map(({ d, dx, dy, shadow, face, edge }, layer) => (
                          <g key={layer}>
                            <path d={d} transform={`translate(${dx} ${dy})`} fill={shadow} />
                            <path d={d} fill={face} stroke={edge} strokeWidth={1.15} />
                          </g>
                        ))}
                      </svg>
                    </Link>
                  </li>
                );
              })}
            </ol>
          ) : null}
          <div className={first.length ? styles.shade : ""}>
            <div className={styles.pocket} style={first.length ? undefined : { mask: "none" }}>
              <YourPlace board={board} people={people} shown={shown} scope={scope} />
            </div>
          </div>
        </div>
      </div>

      {rest.length ? (
        <ol className="flex flex-col gap-1" aria-label="More ranks">
          {rest.map((e) => (
            <Row key={e.handle} e={e} me={e.handle === mine?.handle} share={e.totalTokens / top} />
          ))}
        </ol>
      ) : null}

      {waiting.length ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-[26px] font-bold leading-tight tracking-[-0.03em]">
            {shown === "all" ? "Not Synced Yet" : `Nothing ${titled[shown]}`}
          </h2>
          <ul className="flex flex-col gap-1">
            {waiting.map((e) => (
              <li key={e.handle} className="flex items-center justify-between gap-4 py-2">
                <Person e={e} />
                {e.postedToday ? null : <NudgeButton handle={e.handle} />}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/** Your own place, and how far it is to the next person. */
function YourPlace({ board, people, shown, scope }: { board: Board; people: BoardEntry[]; shown: Range; scope: Scope }) {
  const { me } = board;
  if (!me?.rank) {
    return (
      <>
        <div>
          <p className="text-[28px] font-semibold leading-tight tracking-[-0.045em]">You&apos;re Not Ranked Yet</p>
          <p className={`mt-1.5 text-[17px] ${styles.quiet}`}>
            {people.length
              ? `Sync your tokens to join ${people[0].displayName}${people.length > 1 ? ` and ${people.length - 1} more` : ""}.`
              : "Nobody has synced yet. Be the first."}
          </p>
        </div>
        <Link href="/connect" className="btn btn-lg">
          Connect your computer
        </Link>
      </>
    );
  }
  return (
    <>
      <div className="min-w-0">
        <p className="text-[28px] font-semibold leading-tight tracking-[-0.045em] sm:text-[34px]">You&apos;re #{me.rank}</p>
        <p className={`mt-1.5 text-[17px] ${styles.quiet}`}>
          {compact(me.totalTokens)} tokens {shown === "all" ? "in all" : during[shown]}. {nextStep(board, shown, scope)}
        </p>
      </div>
      <button type="button" onClick={() => openInvite()} className="btn btn-lg">
        Invite friends
      </button>
    </>
  );
}

function Person({ e, me }: { e: BoardEntry; me?: boolean }) {
  return (
    <Link href={`/u/${e.handle}`} className="flex min-w-0 items-center gap-3.5">
      <Avatar name={e.displayName} handle={e.handle} src={e.avatar} size={44} />
      <span className="min-w-0">
        <span className="block truncate text-[17px] font-semibold text-bone">{me ? "You" : e.displayName}</span>
        <span className="flex items-center gap-2.5 text-[15px] text-fog">
          <span className="truncate">@{e.handle}</span>
          {e.streak > 0 ? (
            <span className="flex shrink-0 items-center gap-1 tabular" title={`${e.streak} day streak`}>
              <Flame size={14} aria-hidden /> {e.streak}
              <span className="sr-only"> day streak</span>
            </span>
          ) : null}
        </span>
      </span>
    </Link>
  );
}

function Row({ e, me, share }: { e: BoardEntry; me: boolean; share: number }) {
  return (
    <li className={`grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded-2xl py-2.5 pr-3 @3xl/page:grid-cols-[2.5rem_minmax(0,17rem)_minmax(0,1fr)_9rem] ${me ? "bg-panel-2" : ""}`}>
      <span className="text-center font-display text-[17px] font-bold text-fog tabular">{e.rank}</span>
      <Person e={e} me={me} />
      <span aria-hidden className="hidden h-2.5 rounded-full bg-bone @3xl/page:block" style={{ width: `${Math.max(1, share * 100)}%` }} />
      <span className="text-right">
        <span className="block font-display text-[19px] font-bold tabular">{compact(e.totalTokens)}</span>
        <span className="block whitespace-nowrap text-[14px] text-fog">{posted(e)}</span>
      </span>
    </li>
  );
}
