"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BurnCard } from "./BurnCard";
import { openInvite } from "./InviteDialog";
import { Avatar } from "./Avatar";
import { FollowButton } from "./FollowButton";
import { TokenMark } from "./Logo";
import { compact } from "@/lib/format";
import type { Burn, Suggestion } from "@/lib/types";

export function Feed() {
  const [burns, setBurns] = useState<Burn[] | null>(null);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    fetch("/api/feed", { signal })
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((d) => {
        if (signal.aborted) return;
        setBurns(d.burns);
        setViewerId(d.viewerId ?? null);
      })
      .catch(() => {
        if (!signal.aborted) setBurns((current) => current ?? []);
      });
    fetch("/api/discover", { signal })
      .then((r) => r.json())
      .then((d) => {
        if (!signal.aborted) setSuggestions((d.suggestions as Suggestion[]).slice(0, 12));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [revision]);

  function moderated(burn: Burn, action: "report" | "block") {
    if (action === "block") {
      setBurns((current) => current?.filter((item) => item.userId !== burn.userId) ?? null);
      setSuggestions((current) => current.filter((person) => person.handle !== burn.handle));
    }
    setNotice(action === "block" ? `Blocked @${burn.handle}.` : "Report sent.");
    setRevision((current) => current + 1);
  }

  const posts =
    burns === null ? (
      <div className="flex flex-col gap-6" aria-busy>
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-[420px] animate-pulse rounded-[24px] bg-panel-2" />
        ))}
      </div>
    ) : burns.length === 0 ? (
      <div className="flex flex-col items-center gap-4 rounded-[24px] bg-panel-2 px-6 py-16 text-center">
        <TokenMark size={40} className="opacity-60" />
        <div>
          <p className="font-display text-xl font-bold">No burns yet</p>
          <p className="mt-1 text-[16px] text-fog">Be the first to sync today&apos;s usage.</p>
        </div>
        <Link href="/connect" className="btn btn-primary btn-md">
          Sync your tokens
        </Link>
      </div>
    ) : (
      <div className="flex flex-col gap-6">
        {burns.map((b, i) => (
          <BurnCard key={b.id} burn={b} index={i} viewerId={viewerId} onModerated={(action) => moderated(b, action)} />
        ))}
      </div>
    );

  // On a phone: people to follow slide across the top. On a computer: they sit in a column on
  // the right, beside the posts, with the invite button.
  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,620px)_300px] lg:justify-between xl:grid-cols-[minmax(0,640px)_320px]">
      <div className="flex min-w-0 flex-col gap-6">
        {notice && <p role="status" className="text-fog">{notice}</p>}
        {suggestions.length > 0 && (
          <div className="lg:hidden">
            <DiscoverRail suggestions={suggestions} />
          </div>
        )}
        {posts}
      </div>

      <aside className="hidden flex-col gap-10 lg:sticky lg:top-28 lg:flex">
        {viewerId ? (
          <div className="flex flex-col items-start gap-3 rounded-[24px] bg-panel-2 p-6">
            <h2 className="font-display text-xl font-bold tracking-tight">Bring Your Friends</h2>
            <p className="text-[15px] leading-relaxed text-fog">
              Anyone who joins with your link shows up in your feed right away.
            </p>
            <button type="button" onClick={() => openInvite()} className="btn btn-primary btn-md mt-1">
              Invite friends
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-3 rounded-[24px] bg-panel-2 p-6">
            <h2 className="font-display text-xl font-bold tracking-tight">Join The Feed</h2>
            <p className="text-[15px] leading-relaxed text-fog">
              Sync your tokens, follow friends and see where you rank.
            </p>
            <Link href="/login" className="btn btn-primary btn-md mt-1">
              Start burning
            </Link>
          </div>
        )}
        {suggestions.length > 0 && <FollowList suggestions={suggestions.slice(0, 6)} />}
      </aside>
    </div>
  );
}

function FollowList({ suggestions }: { suggestions: Suggestion[] }) {
  return (
    <section aria-labelledby="follow-title" className="flex flex-col gap-3">
      <h2 id="follow-title" className="text-[16px] font-semibold text-bone">
        People to follow
      </h2>
      <ul className="-mx-2 flex flex-col">
        {suggestions.map((s) => (
          <li key={s.handle} className="flex items-center gap-3 rounded-2xl px-2 py-2">
            <Link href={`/u/${s.handle}`} className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar name={s.displayName} handle={s.handle} src={s.avatarUrl} size={40} />
              <div className="min-w-0">
                <div className="truncate text-[15px] font-semibold text-bone">{s.displayName}</div>
                <div className="truncate text-[14px] text-fog">
                  {s.posts > 0 ? `${compact(s.totalTokens)} burned` : `@${s.handle}`}
                </div>
              </div>
            </Link>
            <FollowButton handle={s.handle} size="sm" />
          </li>
        ))}
      </ul>
    </section>
  );
}

function DiscoverRail({ suggestions }: { suggestions: Suggestion[] }) {
  return (
    <div className="flex flex-col gap-2.5">
      <h2 className="px-1 text-[16px] font-semibold text-bone">People to follow</h2>
      <div className="hide-scroll -mx-5 flex gap-3 overflow-x-auto px-5 pb-1">
        {suggestions.map((s) => (
          <div
            key={s.handle}
            className="flex w-40 shrink-0 flex-col items-center gap-2 rounded-[20px] bg-panel-2 p-4 text-center"
          >
            <Link href={`/u/${s.handle}`} className="flex flex-col items-center gap-2">
              <Avatar name={s.displayName} handle={s.handle} src={s.avatarUrl} size={48} />
              <div className="min-w-0">
                <div className="truncate text-[15px] font-semibold text-bone">{s.displayName}</div>
                <div className="truncate text-[14px] text-fog">@{s.handle}</div>
              </div>
            </Link>
            <div className="text-[13px] text-dim">
              {s.posts > 0 ? `${compact(s.totalTokens)} burned` : "new here"}
            </div>
            <FollowButton handle={s.handle} size="sm" />
          </div>
        ))}
      </div>
    </div>
  );
}
