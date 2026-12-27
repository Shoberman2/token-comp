"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2, Shuffle, X } from "lucide-react";

/** Opens the invite pop-up from anywhere on the page (the nav listens for it). */
export const OPEN_INVITE_EVENT = "atm-open-invite";

export function openInvite(tab: "friends" | "team" = "friends") {
  window.dispatchEvent(new CustomEvent(OPEN_INVITE_EVENT, { detail: tab }));
}

type Org = {
  id: string;
  name: string;
  slug: string;
  visibility: "public" | "private";
  joinCode: string;
  role: "owner" | "member";
};

/**
 * Invite friends and run your team, in one pop-up: a sheet from the bottom on a phone, a
 * centered window on a computer. Native <dialog>, so Escape, focus and the backdrop work.
 */
export function InviteDialog({ joinCode, handle }: { joinCode?: string; handle: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [tab, setTab] = useState<"friends" | "team">("friends");

  useEffect(() => {
    function open(event: Event) {
      const wanted = (event as CustomEvent).detail;
      setTab(wanted === "team" ? "team" : "friends");
      if (!ref.current?.open) ref.current?.showModal();
      // Start on the title, so no button wears a focus ring the moment it opens.
      titleRef.current?.focus();
    }
    window.addEventListener(OPEN_INVITE_EVENT, open);
    // A link to any page with #invite or #team opens it.
    if (window.location.hash === "#invite" || window.location.hash === "#team") {
      openInvite(window.location.hash === "#team" ? "team" : "friends");
    }
    return () => window.removeEventListener(OPEN_INVITE_EVENT, open);
  }, []);

  function close() {
    ref.current?.close();
    if (window.location.hash === "#invite" || window.location.hash === "#team") {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="invite-title"
      onClick={(event) => {
        if (event.target === ref.current) close();
      }}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      className="sheet bg-ink text-bone"
    >
      <div className="flex flex-col gap-6 p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <h2
            id="invite-title"
            ref={titleRef}
            tabIndex={-1}
            className="font-display text-[28px] font-bold leading-tight tracking-[-0.03em] outline-none"
          >
            {tab === "friends" ? "Invite Friends" : "Your Team"}
          </h2>
          <button type="button" onClick={close} aria-label="Close" className="btn btn-soft btn-round -mr-1 -mt-1 shrink-0">
            <X size={18} />
          </button>
        </div>

        <div role="tablist" aria-label="Invite" className="grid grid-cols-2 rounded-full bg-panel-2 p-1">
          {(["friends", "team"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`h-10 rounded-full text-[15px] font-semibold transition ${
                tab === t ? "bg-ink text-bone shadow-[0_1px_2px_rgba(0,0,0,0.08),0_4px_14px_-6px_rgba(0,0,0,0.18)]" : "text-fog hover:text-bone"
              }`}
            >
              {t === "friends" ? "Friends" : "Team"}
            </button>
          ))}
        </div>

        {tab === "friends" ? <FriendsPanel joinCode={joinCode} handle={handle} /> : <TeamPanel onOpen={close} />}
      </div>
    </dialog>
  );
}

const noSubscribe = () => () => {};

/** The site's address, known only in the browser (empty while rendering on the server). */
function useOrigin() {
  return useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
}

const challenges = [
  { question: "What’s your top model today?", color: "#ff926d", ink: "#33190f" },
  { question: "Who burned more tokens today?", color: "#a3e6ca", ink: "#0b3028" },
  { question: "Can we both keep a 7-day streak?", color: "#a7d5ff", ink: "#0b2339" },
];

function FriendsPanel({ joinCode, handle }: { joinCode?: string; handle: string }) {
  const origin = useOrigin();
  const joinUrl = joinCode && origin ? `${origin}/join/${encodeURIComponent(joinCode)}` : "";
  const profileUrl = origin ? `${origin}/u/${handle}` : "";
  const canShare = useSyncExternalStore(noSubscribe, () => typeof navigator.share === "function", () => false);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState("");
  const challenge = challenges[index];
  const invite = `${challenge.question} Compare token wallets with me on aitokenmaxxing. Join to become friends with @${handle}.`;

  async function share() {
    setResult("");
    try {
      if (canShare) await navigator.share({ title: "Join me on aitokenmaxxing", text: invite, url: joinUrl });
      else {
        await navigator.clipboard.writeText(invite + " " + joinUrl);
        setResult("Invite copied");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setResult("Select the invitation below to copy it.");
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {joinUrl ? (
        <>
          <div className="relative mt-3 isolate">
            {[2, 1].map((offset) => (
              <div key={offset} aria-hidden className="absolute inset-0 -z-10 rounded-[22px]"
                style={{ background: challenges[(index + offset) % challenges.length].color,
                  transform: `translateY(-${offset * 8}px) scaleX(${1 - offset * .045})` }} />
            ))}
            <div style={{ background: challenge.color, color: challenge.ink }}
              className="flex flex-col gap-6 rounded-[22px] p-5 shadow-[0_-2px_10px_#0001]">
              <div className="flex items-center justify-between gap-3">
                <span className="truncate font-semibold tracking-tight">@{handle}</span>
                <button type="button" onClick={() => { setIndex((index + 1) % challenges.length); setResult(""); }}
                  className="-my-2 flex min-h-11 shrink-0 items-center gap-2 rounded-full px-2 text-sm font-semibold hover:bg-black/5">
                  <Shuffle size={16} aria-hidden /> Shuffle
                </button>
              </div>
              <p aria-live="polite" className="max-w-[15ch] text-[30px] leading-[1.05] font-semibold tracking-[-.055em]">
                {challenge.question}
              </p>
            </div>
          </div>
          <p className="text-[15px] leading-relaxed text-fog">
            Anyone who joins with this link becomes your friend. You’ll follow each other and can nudge each other to sync.
          </p>
          <button type="button" onClick={share} className="btn btn-primary btn-md w-full">
            {canShare ? "Share invite" : "Copy invite"}
          </button>
          {result && <p role="status" className="text-sm">{result}</p>}
          {result.startsWith("Select") && <textarea readOnly aria-label="Invitation" className="h-28 select-all text-sm"
            onFocus={(e) => e.target.select()} value={invite + " " + joinUrl} />}
          <LinkField label="Your invite link" value={joinUrl} />
        </>
      ) : <p role="status">Your invite link is unavailable. Refresh the page to try again.</p>}
      <LinkField label="Your public profile" value={profileUrl} />
    </div>
  );
}

/** A read-only link with its Copy button filling the end of the field. */
function LinkField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  async function copy() {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setManual(false);
    } catch {
      setCopied(false);
      setManual(true);
      field.current?.select();
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[15px] font-medium text-fog">{label}</span>
      <div className="flex h-12 items-stretch overflow-hidden rounded-full bg-panel-2">
        <input ref={field} readOnly aria-label={label} value={value} placeholder="Loading…"
          onFocus={(e) => e.target.select()}
          className="min-w-0 flex-1 self-center truncate pl-5 pr-3 font-mono text-[14px] text-bone" />
        <button
          type="button"
          disabled={!value}
          onClick={copy}
          className="btn btn-primary h-full rounded-full px-6 text-[15px] hover:!translate-y-0"
          aria-label={`Copy ${label.toLowerCase()}`}
        >
          {copied ? (
            <>
              <Check size={16} aria-hidden /> Copied
            </>
          ) : (
            "Copy"
          )}
        </button>
      </div>
      {manual && <span role="status" className="text-sm">Copy the selected link manually.</span>}
    </div>
  );
}

function TeamPanel({ onOpen }: { onOpen: () => void }) {
  const [orgs, setOrgs] = useState<Org[] | null>(null);
  const [name, setName] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const origin = useOrigin();
  const router = useRouter();

  const load = useCallback(() => {
    fetch("/api/orgs")
      .then((r) => r.json())
      .then((d) => setOrgs(Array.isArray(d?.orgs) ? d.orgs : []))
      .catch(() => setOrgs([]));
  }, []);

  useEffect(load, [load]);

  async function send(url: string, method: "POST" | "PATCH", body: object, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || fallback);
      load();
      router.refresh(); // the rail lists your teams
      setName("");
      setCode("");
    } catch (e) {
      setError(e instanceof Error ? e.message : fallback);
    } finally {
      setBusy(false);
    }
  }

  if (orgs === null) {
    return (
      <div className="flex flex-col gap-3" aria-busy>
        <div className="h-6 w-2/3 animate-pulse rounded-full bg-panel-2" />
        <div className="h-12 animate-pulse rounded-full bg-panel-2" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {orgs.length > 0 ? (
        orgs.map((org) => (
          <div key={org.id} className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="truncate font-display text-xl font-bold">{org.name}</div>
                <div className="text-[15px] text-fog">
                  {org.role === "owner" ? "You run this team" : "You're a member"} ·{" "}
                  {org.visibility === "private" ? "Only members can see it" : "Anyone can see it"}
                </div>
              </div>
              <Link href={`/o/${org.slug}`} onClick={onOpen} className="btn btn-soft btn-sm shrink-0">
                Open
              </Link>
            </div>
            <LinkField label="Team invite link" value={origin ? `${origin}/orgs/join/${org.joinCode}` : ""} />
            {org.role === "owner" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  send(
                    `/api/orgs/${org.slug}`,
                    "PATCH",
                    { visibility: org.visibility === "private" ? "public" : "private" },
                    "Could not update who can see it.",
                  )
                }
                className="btn btn-quiet w-fit px-0 text-[15px] underline underline-offset-4"
              >
                {org.visibility === "private" ? "Let anyone see the team page" : "Make the team page members only"}
              </button>
            ) : null}
          </div>
        ))
      ) : (
        <>
          <p className="text-[16px] leading-relaxed text-fog">
            Make a team page that ranks everyone at your company, then share its invite link.
          </p>
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim()) send("/api/orgs", "POST", { name, visibility: isPrivate ? "private" : "public" }, "Could not make the team.");
            }}
          >
            <label className="flex flex-col gap-2">
              <span className="text-[15px] font-medium text-fog">Team name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 80))}
                placeholder="Your company"
                className="field"
              />
            </label>
            <label className="flex cursor-pointer items-center gap-3 py-1 text-[15px] text-fog">
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(e) => setIsPrivate(e.target.checked)}
                className="h-5 w-5 accent-current"
              />
              Only members can see the team page
            </label>
            <button type="submit" disabled={busy || !name.trim()} className="btn btn-primary btn-md w-full">
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
              Make a team
            </button>
          </form>

          <form
            className="flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (code.trim()) send("/api/orgs/join", "POST", { code }, "Could not join that team.");
            }}
          >
            <span className="text-[15px] font-medium text-fog">Have a team code?</span>
            <div className="flex h-12 items-stretch overflow-hidden rounded-full bg-panel-2 focus-within:shadow-[0_0_0_2px_var(--ring)]">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Paste the code"
                aria-label="Team code"
                className="min-w-0 flex-1 bg-transparent pl-5 pr-3 text-[16px] text-bone outline-none placeholder:text-dim"
              />
              <button type="submit" disabled={busy || !code.trim()} className="btn btn-soft h-full rounded-full bg-ash px-6 text-[15px] hover:!translate-y-0">
                Join
              </button>
            </div>
          </form>
        </>
      )}

      {error ? (
        <p role="alert" className="rounded-2xl bg-panel-2 px-4 py-3 text-[15px] text-bone">
          {error}
        </p>
      ) : null}
    </div>
  );
}
