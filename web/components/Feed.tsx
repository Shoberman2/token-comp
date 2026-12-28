"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { BurnCard } from "./BurnCard";
import { openInvite } from "./InviteDialog";
import { Avatar } from "./Avatar";
import { FollowButton } from "./FollowButton";
import { TokenMark } from "./Logo";
import { compact } from "@/lib/format";
import { useFirst } from "@/lib/use-first";
import type { Burn, FirstFeed, Suggestion } from "@/lib/types";

const SUGGESTED = 12;

export function Feed({ signedIn, first: sent }: { signedIn: boolean; first: FirstFeed | null }) {
  const first = useFirst(sent);
  const [burns, setBurns] = useState<Burn[] | null>(first?.burns ?? null);
  const [viewerId, setViewerId] = useState<string | null>(first?.viewerId ?? null);
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  // Null until they arrive, so nobody is told there is no one to follow too early.
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(first?.suggestions?.slice(0, SUGGESTED) ?? null);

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
        if (!signal.aborted) setSuggestions((d.suggestions as Suggestion[]).slice(0, SUGGESTED));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [revision]);

  function moderated(burn: Burn, action: "report" | "block") {
    if (action === "block") {
      setBurns((current) => current?.filter((item) => item.userId !== burn.userId) ?? null);
      setSuggestions((current) => current?.filter((person) => person.handle !== burn.handle) ?? null);
    }
    setNotice(action === "block" ? `Blocked @${burn.handle}.` : "Report sent.");
    setRevision((current) => current + 1);
  }

  // Beside the posts on a computer. On a phone there is no room, so they come after the second post.
  const people = (
    <aside className="flex flex-col gap-10">
      {signedIn ? (
        <div className="flex flex-col items-start gap-3 rounded-[24px] bg-panel-2 p-6">
          <h2 className="font-display text-[22px] font-bold tracking-[-0.03em]">Bring Your Friends</h2>
          <p className="text-[16px] leading-relaxed text-fog">
            Anyone who joins with your link shows up in your feed right away.
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            <button type="button" onClick={() => openInvite()} className="btn btn-primary btn-md">
              Invite friends
            </button>
            <button type="button" onClick={() => openInvite("team")} className="btn btn-quiet btn-md px-3">
              Invite your team
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-[24px] bg-panel-2 p-6">
          <h2 className="font-display text-[22px] font-bold tracking-[-0.03em]">Join The Feed</h2>
          <p className="text-[16px] leading-relaxed text-fog">
            Sync your tokens, follow friends and see where you rank.
          </p>
          <Link href="/login" className="btn btn-primary btn-md mt-1">
            Start burning
          </Link>
        </div>
      )}
      {suggestions ? <FollowList suggestions={suggestions} signedIn={signedIn} /> : null}
    </aside>
  );

  const narrow = <div className="py-4 @4xl/page:hidden">{people}</div>;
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
          <Fragment key={b.id}>
            <BurnCard burn={b} index={i} viewerId={viewerId} onModerated={(action) => moderated(b, action)} />
            {i === 1 ? narrow : null}
          </Fragment>
        ))}
      </div>
    );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-10 @4xl/page:grid-cols-[minmax(0,640px)_minmax(280px,320px)] @4xl/page:justify-between">
      <div className="flex min-w-0 flex-col gap-6">
        {notice && <p role="status" className="text-fog">{notice}</p>}
        {posts}
        {burns && burns.length < 2 ? narrow : null}
      </div>
      <div className="hidden @4xl/page:sticky @4xl/page:top-10 @4xl/page:block">{people}</div>
    </div>
  );
}

const FIRST = 6;

function FollowList({ suggestions, signedIn }: { suggestions: Suggestion[]; signedIn: boolean }) {
  const [all, setAll] = useState(false);
  if (!suggestions.length && !signedIn) return null;
  return (
    <section aria-label="People to follow" className="flex flex-col gap-3">
      <h2 className="font-display text-[22px] font-bold tracking-[-0.03em]">
        People To Follow
      </h2>
      {suggestions.length ? (
        <>
          <ul className="flex flex-col gap-1">
            {(all ? suggestions : suggestions.slice(0, FIRST)).map((s) => (
              <li key={s.handle} className="flex items-center gap-3 py-1.5">
                <Link href={`/u/${s.handle}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={s.displayName} handle={s.handle} src={s.avatarUrl ?? undefined} size={44} />
                  <span className="min-w-0">
                    <span className="block truncate text-[16px] font-semibold text-bone">{s.displayName}</span>
                    <span className="block truncate text-[15px] text-fog">
                      {s.posts > 0 ? `${compact(s.totalTokens)} tokens` : "New here"}
                    </span>
                  </span>
                </Link>
                <FollowButton handle={s.handle} size="sm" />
              </li>
            ))}
          </ul>
          {suggestions.length > FIRST && !all ? (
            <button type="button" onClick={() => setAll(true)} className="btn btn-quiet btn-md w-fit px-0">
              Show more
            </button>
          ) : null}
        </>
      ) : (
        <p className="text-[16px] leading-relaxed text-fog">
          You already follow everyone here. New people show up in this list as they join.
        </p>
      )}
    </section>
  );
}
