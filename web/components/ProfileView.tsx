"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Copy, ExternalLink, Trophy } from "lucide-react";
import { Avatar } from "./Avatar";
import { ModerationActions } from "./ModerationActions";
import { FollowButton } from "./FollowButton";
import { NudgeButton } from "./NudgeButton";
import { Counter } from "./Counter";
import { compact } from "@/lib/format";
import type { Profile } from "@/lib/types";

export function ProfileView({ handle, insights }: { handle?: string; insights?: React.ReactNode }) {
  const [data, setData] = useState<{ profile: Profile; isFollowing: boolean; isSelf: boolean } | null>(null);
  const [missing, setMissing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");

  const target = handle ?? "";

  const load = useCallback(() => {
    if (!target) return;
    fetch(`/api/profile?handle=${encodeURIComponent(target)}`)
      .then(async (res) => {
        if (res.status === 404) {
          setMissing(true);
          return null;
        }
        if (!res.ok) throw new Error("Could not load profile.");
        return res.json();
      })
      .then((next) => {
        if (next) setData(next);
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
      <div className="glass rounded-card p-5">
        <Link href="/login?mode=sign-in&next=/profile" className="font-semibold text-bone underline underline-offset-4">
          Sign in to view your profile
        </Link>
      </div>
    );
  }

  if (missing) {
    return <div className="glass rounded-card p-5 text-sm text-fog" role="status">{notice || "Profile not found."}</div>;
  }

  if (!data) return <div className="h-64 animate-pulse rounded-card bg-ash" />;

  const p = data.profile;

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-5 pt-2">
        <div className="flex items-start gap-4">
          <Avatar name={p.displayName} handle={p.handle} src={p.avatarUrl} size={88} />
          <div className="min-w-0 flex-1 pt-1">
            <h1 className="truncate font-display text-[28px] font-bold leading-tight tracking-tight">{p.displayName}</h1>
            <div className="truncate text-[15px] text-fog">
              @{p.handle}
              {p.company ? <span> · {p.company}</span> : null}
            </div>
            {p.website ? (
              <a
                href={p.website}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-[15px] text-bone underline underline-offset-4"
              >
                {p.website.replace(/^https?:\/\//, "").replace(/\/$/, "")} <ExternalLink size={13} />
              </a>
            ) : null}
          </div>
        </div>

        {p.bio ? <p className="text-[15px] leading-relaxed text-fog">{p.bio}</p> : null}

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px] text-fog">
          <span>
            <strong className="font-semibold text-bone tabular">{p.followers}</strong> follower{p.followers === 1 ? "" : "s"}
          </span>
          <span>
            <strong className="font-semibold text-bone tabular">{p.following}</strong> following
          </span>
          {p.rank ? (
            <span className="inline-flex items-center gap-1">
              <Trophy size={14} className="text-bone" />
              <strong className="font-semibold text-bone">#{p.rank}</strong> all time
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.isSelf ? (
            <Link href="/profile" className="rounded-(--radius-control) bg-bone px-4 py-2 text-sm font-bold text-ink">
              Edit profile
            </Link>
          ) : (
            <>
              <FollowButton handle={p.handle} initialFollowing={data.isFollowing} onChange={load} />
              {data.isFollowing && !p.postedToday ? <NudgeButton handle={p.handle} /> : null}
            </>
          )}
          <button
            type="button"
            onClick={copyProfile}
            className="inline-flex h-9 items-center gap-1.5 rounded-(--radius-control) border border-line px-3 text-sm font-semibold text-fog transition hover:text-bone"
          >
            <Copy size={14} /> {copied ? "Copied" : "Copy link"}
          </button>
          {!data.isSelf && p.id && (
            <ModerationActions userId={p.id} handle={p.handle} onComplete={(action) => {
              setNotice(action === "block" ? `Blocked @${p.handle}.` : "Report sent.");
              if (action === "block") setMissing(true);
            }} />
          )}
        </div>
        {notice && <p role="status" className="text-fog">{notice}</p>}
      </section>

      <section className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4" aria-label="Totals">
        <Stat label="Day streak" value={p.streak} />
        <Stat label="Tokens burned" value={p.totalTokens} />
        <Stat label="Best day" value={p.bestDayTokens} />
        <Stat label="Burns" value={p.posts} />
      </section>

      {insights}

      <section className="flex flex-col gap-3" aria-labelledby="burns-title">
        <h2 id="burns-title" className="font-display text-xl font-bold tracking-tight">
          {p.posts > 0 ? "Burns" : "No Burns Yet"}
        </h2>
        {p.burns.length === 0 ? (
          <div className="glass rounded-card px-6 py-10 text-center text-[15px] text-fog">
            {data.isSelf ? (
              <Link href="/start" className="font-semibold text-bone underline underline-offset-4">
                Sync your first day
              </Link>
            ) : (
              "Nothing synced yet."
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {p.burns.map((b) => (
              <Link key={b.id} href={`/b/${b.id}`} className="relative aspect-square overflow-hidden rounded-[12px] lit">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={b.imageUrl} alt={`${compact(b.tokens)} tokens`} className="h-full w-full object-cover" loading="lazy" />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2.5 py-2">
                  <div className="font-display text-base font-bold text-white">{compact(b.tokens)}</div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="font-display text-[28px] font-bold leading-tight tracking-tight">
        <Counter value={value} />
      </div>
      <div className="text-sm text-fog">{label}</div>
    </div>
  );
}
