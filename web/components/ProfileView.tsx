"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Trophy } from "lucide-react";
import { Avatar } from "./Avatar";
import { ModerationActions } from "./ModerationActions";
import { FollowButton } from "./FollowButton";
import { NudgeButton } from "./NudgeButton";
import { openEditProfile } from "./portal/EditProfile";
import { Counter } from "./Counter";
import { compact } from "@/lib/format";
import { useFirst } from "@/lib/use-first";
import { useHydrated } from "@/lib/use-hydrated";
import type { Burn, Profile } from "@/lib/types";

type Loaded = { profile: Profile; isFollowing: boolean; isSelf: boolean };

/**
 * Someone's public profile. Others see who they are, their streak and how many tokens they burn,
 * and the days they posted. Each post has that day's models and cost; the sums are on their own Usage page.
 * On a computer: who they are on the left, the numbers and posts on the right.
 */
export function ProfileView({ handle, first: sent = null, insights }: { handle?: string; first?: Loaded | null; insights?: React.ReactNode }) {
  // What came with the page shows at once. The rest of a long list of days comes with the next read.
  const first = useFirst(sent);
  const [data, setData] = useState<Loaded | null>(first);
  const reads = useRef(0);
  const [missing, setMissing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");

  const target = handle ?? "";

  const load = useCallback(() => {
    if (!target) return;
    const read = ++reads.current;
    fetch(`/api/profile?handle=${encodeURIComponent(target)}`)
      .then(async (res) => {
        if (read !== reads.current) return null;
        if (res.status === 404) {
          setMissing(true);
          return null;
        }
        if (!res.ok) throw new Error("Could not load profile.");
        return res.json();
      })
      .then((next) => {
        if (next && read === reads.current) setData(next);
      })
      .catch(() => {});
  }, [target]);

  useEffect(() => {
    load();
  }, [load]);

  async function copyProfile() {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  if (!target) {
    return (
      <div className="reading rounded-[24px] bg-panel-2 p-6">
        <Link href="/login?mode=sign-in&next=/profile" className="font-semibold text-bone underline underline-offset-4">
          Sign in to view your profile
        </Link>
      </div>
    );
  }

  if (missing) {
    return (
      <div className="reading rounded-[24px] bg-panel-2 p-6 text-[16px] text-fog" role="status">
        {notice || "Profile not found."}
      </div>
    );
  }

  if (!data) return <ProfileSkeleton />;

  const p = data.profile;

  return (
    <div className="below-account grid grid-cols-[minmax(0,1fr)] items-start gap-12 @4xl/page:grid-cols-[300px_minmax(0,1fr)] @4xl/page:gap-16">
      <aside className="flex flex-col gap-6 @4xl/page:sticky @4xl/page:top-24">
        <div className="flex items-center gap-5 @4xl/page:flex-col @4xl/page:items-start">
          <Avatar name={p.displayName} handle={p.handle} src={p.avatarUrl} size={112} className="hidden @4xl/page:grid" />
          <Avatar name={p.displayName} handle={p.handle} src={p.avatarUrl} size={80} className="@4xl/page:hidden" />
          <div className="min-w-0">
            <h1 className="truncate font-display text-[30px] font-bold leading-tight tracking-[-0.03em] @4xl/page:text-[34px]">
              {p.displayName}
            </h1>
            <div className="truncate text-[16px] text-fog">
              @{p.handle}
              {p.company ? <span> · {p.company}</span> : null}
            </div>
          </div>
        </div>

        {p.bio ? <p className="text-[16px] leading-relaxed text-fog">{p.bio}</p> : null}

        {p.website ? (
          <a
            href={p.website}
            target="_blank"
            rel="noreferrer"
            className="w-fit truncate text-[16px] font-medium text-bone underline underline-offset-4"
          >
            {p.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
          </a>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[16px] text-fog">
          <span>
            <strong className="font-semibold text-bone tabular">{p.followers}</strong> follower{p.followers === 1 ? "" : "s"}
          </span>
          <span>
            <strong className="font-semibold text-bone tabular">{p.following}</strong> following
          </span>
          {p.rank ? (
            <span className="inline-flex items-center gap-1">
              <Trophy size={15} className="text-bone" aria-hidden />
              <strong className="font-semibold text-bone">#{p.rank}</strong> all time
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.isSelf ? (
            <button type="button" onClick={openEditProfile} className="btn btn-primary btn-md">
              Edit profile
            </button>
          ) : (
            <>
              <FollowButton handle={p.handle} initialFollowing={data.isFollowing} onChange={load} />
              {data.isFollowing && !p.postedToday ? <NudgeButton handle={p.handle} /> : null}
            </>
          )}
          <button type="button" onClick={copyProfile} className="btn btn-soft btn-md">
            {copied ? "Copied" : "Copy link"}
          </button>
          {!data.isSelf && p.id && (
            <ModerationActions
              userId={p.id}
              handle={p.handle}
              onComplete={(action) => {
                setNotice(action === "block" ? `Blocked @${p.handle}.` : "Report sent.");
                if (action === "block") setMissing(true);
              }}
            />
          )}
        </div>
        {notice && (
          <p role="status" className="text-fog">
            {notice}
          </p>
        )}
      </aside>

      <div className="flex min-w-0 flex-col gap-14">
        {p.posts > 0 ? (
          <section className="grid grid-cols-2 gap-x-8 gap-y-8 @2xl/page:grid-cols-4" aria-label="Totals">
            <Stat label="Day streak" value={p.streak} />
            <Stat label="Tokens, all time" value={p.totalTokens} />
            <Stat label="Best day" value={p.bestDayTokens} />
            <Stat label="Burns posted" value={p.posts} />
          </section>
        ) : null}

        {insights}

        <section className="flex flex-col gap-5" aria-labelledby="burns-title">
          <h2 id="burns-title" className="font-display text-2xl font-bold tracking-tight">
            {p.posts > 0 ? "Burns" : "No Burns Yet"}
          </h2>
          {p.burns.length === 0 ? (
            <div className="rounded-[24px] bg-panel-2 px-6 py-10 text-center text-[16px] text-fog">
              {data.isSelf ? (
                <Link href="/connect" className="btn btn-primary btn-md">
                  Connect your computer
                </Link>
              ) : (
                `${p.displayName} hasn't posted any tokens yet.`
              )}
            </div>
          ) : (
            <BurnList burns={p.burns} best={p.bestBurn} />
          )}
        </section>
      </div>
    </div>
  );
}

/** Posted days as rows: the date and the tokens, with a bar against their biggest day. */
function BurnList({ burns, best }: { burns: Burn[]; best: number }) {
  const top = Math.max(1, best, ...burns.map((b) => b.tokens));
  // The server doesn't know the reader's time zone. The first render matches it, then their own takes over.
  const timeZone = useHydrated() ? undefined : "UTC";
  return (
    <ol className="-mx-3 flex flex-col">
      {burns.map((b) => (
        <li key={b.id}>
          <Link href={`/b/${b.id}`} className="group flex items-center gap-5 rounded-2xl px-3 py-3 transition hover:bg-panel-2">
            <span className="w-28 shrink-0 text-[15px] text-fog sm:w-32">
              {new Date(b.createdAt).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone })}
            </span>
            <span className="hidden h-2 min-w-0 flex-1 rounded-full bg-panel-2 group-hover:bg-ash sm:block" aria-hidden>
              <span className="block h-2 rounded-full bg-bone" style={{ width: `${Math.max(3, (b.tokens / top) * 100)}%` }} />
            </span>
            <span className="ml-auto font-display text-[18px] font-bold tabular sm:ml-0 sm:w-24 sm:text-right">
              {compact(b.tokens)}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="font-display text-[34px] font-bold leading-none tracking-[-0.03em] md:text-[40px]">
        <Counter value={value} />
      </div>
      <div className="text-[15px] text-fog">{label}</div>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="below-account grid grid-cols-[minmax(0,1fr)] items-start gap-12 @4xl/page:grid-cols-[300px_minmax(0,1fr)] @4xl/page:gap-16" aria-busy>
      <div className="flex flex-col gap-4">
        <div className="h-28 w-28 animate-pulse rounded-full bg-panel-2" />
        <div className="h-8 w-2/3 animate-pulse rounded-full bg-panel-2" />
        <div className="h-5 w-1/3 animate-pulse rounded-full bg-panel-2" />
      </div>
      <div className="flex flex-col gap-6">
        <div className="h-16 animate-pulse rounded-2xl bg-panel-2" />
        <div className="h-64 animate-pulse rounded-[28px] bg-panel-2" />
      </div>
    </div>
  );
}
