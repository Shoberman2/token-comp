"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { Avatar } from "./Avatar";
import type { FollowLists, FollowPerson, ViewerFollowLists } from "@/lib/types";

/** Your follower and following counts. Pressing them shows who those people are. */
export function FriendsDialog({ userId, followers, following }: { userId?: string; followers: number; following: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [lists, setLists] = useState<FollowLists | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    // Nobody's friends stay up while the account is checked again. The link or button that had the
    // keyboard focus goes with them, so the title takes it.
    title.current?.focus();
    setLists(null);
    setFailed(false);
    try {
      const res = await fetch("/api/follow");
      const next = res.ok ? ((await res.json()) as ViewerFollowLists) : null;
      if (request !== latest.current) return;
      // Signed out, or in as somebody else, in another tab: this whole page is out of date.
      if (res.status === 401 || (next && userId && next.viewerId !== userId)) return window.location.reload();
      if (!next) throw new Error();
      setLists(next);
    } catch {
      if (request === latest.current) setFailed(true);
    }
  }, [userId]);

  // Coming back from another tab, the account may have changed.
  useEffect(() => {
    function onFocus() {
      if (dialog.current?.open) void load();
    }
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  function open() {
    dialog.current?.showModal();
    void load();
  }

  // Nothing is kept for the next time, and an answer still on its way is ignored.
  function forget() {
    latest.current++;
    setLists(null);
    setFailed(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        className="flex min-h-11 w-fit flex-wrap items-center gap-x-5 gap-y-1 text-[16px] text-fog transition hover:text-bone"
      >
        <span>
          <strong className="font-semibold text-bone tabular">{followers}</strong> follower{followers === 1 ? "" : "s"}
        </span>
        <span>
          <strong className="font-semibold text-bone tabular">{following}</strong> following
        </span>
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="friends-title"
        onClose={forget}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current?.close();
        }}
        className="sheet bg-ink text-bone"
      >
        <div className="flex flex-col gap-8 p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <h2
              id="friends-title"
              ref={title}
              tabIndex={-1}
              className="font-display text-[28px] font-bold leading-tight tracking-[-0.03em] outline-none"
            >
              Your Friends
            </h2>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label="Close"
              className="btn btn-soft btn-round -mr-1 -mt-1 shrink-0"
            >
              <X size={18} />
            </button>
          </div>
          {failed ? (
            <div role="alert" className="flex flex-col items-start gap-4 text-[16px] text-fog">
              Could not load your friends.
              <button type="button" onClick={load} className="btn btn-soft btn-md">
                Try again
              </button>
            </div>
          ) : lists ? (
            <>
              <People onOpen={() => dialog.current?.close()} title="Following" people={lists.following} empty="You don't follow anyone yet." />
              <People onOpen={() => dialog.current?.close()} title="Followers" people={lists.followers} empty="Nobody follows you yet." />
            </>
          ) : (
            <div className="h-32 animate-pulse rounded-[20px] bg-panel-2" aria-busy aria-label="Loading your friends" />
          )}
        </div>
      </dialog>
    </>
  );
}

function People({ title, people, empty, onOpen }: { title: string; people: FollowPerson[]; empty: string; onOpen: () => void }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[16px] font-semibold text-bone">{title}</h3>
      {people.length === 0 ? (
        <p className="text-[16px] text-fog">{empty}</p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {people.map((p) => (
            <li key={p.handle}>
              <Link href={`/u/${p.handle}`} onClick={onOpen} className="flex items-center gap-3 rounded-2xl px-2 py-2 transition hover:bg-panel-2">
                <Avatar name={p.displayName} handle={p.handle} src={p.avatarUrl} size={44} />
                <span className="min-w-0">
                  <span className="block truncate text-[16px] font-semibold text-bone">{p.displayName}</span>
                  <span className="block truncate text-[15px] text-fog">@{p.handle}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
