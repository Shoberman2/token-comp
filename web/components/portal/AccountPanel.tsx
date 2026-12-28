"use client";

import type { Ref } from "react";
import { useImperativeHandle, useRef, useState } from "react";
import Link from "next/link";
import { Laptop, LifeBuoy, LogOut, Settings2, UserRoundPen, UserRoundPlus, Users, type LucideIcon } from "lucide-react";
import { Avatar } from "../Avatar";
import { FriendsDialog } from "../FriendsDialog";
import { openInvite } from "../InviteDialog";
import { openEditProfile } from "./EditProfile";
import { openSettings } from "./Settings";
import { compact } from "@/lib/format";
import { loadClient } from "@/lib/supabase/on-demand";
import type { Account } from "@/lib/types";

/**
 * Who you are and everything about your account, under the profile picture: a panel beneath it on a
 * computer, a sheet from the bottom on a phone.
 */
export function AccountPanel({ me, ref }: { me: Account; ref: Ref<HTMLDialogElement> }) {
  const panel = useRef<HTMLDialogElement>(null);
  useImperativeHandle(ref, () => panel.current!, []);

  const [stuck, setStuck] = useState(false);

  function then(open: () => void) {
    panel.current?.close();
    open();
  }

  async function signOut() {
    // WatchAccount sees it, and leaves the portal here and in every other tab.
    setStuck(false);
    try {
      const { error } = await (await loadClient()).auth.signOut();
      if (error) setStuck(true);
    } catch {
      setStuck(true);
    }
  }

  return (
    <dialog
      ref={panel}
      aria-label="Your profile and settings"
      onClick={(event) => {
        if (event.target === panel.current) panel.current?.close();
      }}
      className="sheet account-panel bg-ink text-bone"
    >
      <div tabIndex={-1} autoFocus className="flex flex-col gap-5 p-6 outline-none lg:p-5">
        <div className="flex items-center gap-4">
          <Avatar name={me.displayName} handle={me.handle} src={me.avatarUrl} size={64} />
          <div className="min-w-0">
            <p className="truncate font-display text-[22px] font-bold leading-tight tracking-[-0.03em]">{me.displayName}</p>
            {me.handle ? (
              <p className="truncate text-[16px] text-fog">
                @{me.handle}
                {me.company ? ` · ${me.company}` : ""}
              </p>
            ) : null}
          </div>
        </div>
        {me.bio ? <p className="text-[16px] leading-relaxed text-fog [overflow-wrap:anywhere]">{me.bio}</p> : null}

        {me.knows.stats ? (
          <dl className="grid grid-cols-3 gap-2 rounded-[20px] bg-panel-2 px-2 py-4 text-center">
            <Fact label="Tokens" value={compact(me.totalTokens)} />
            <Fact label="All-time rank" value={me.rank ? `#${me.rank}` : "None yet"} />
            <Fact label="Streak" value={`${me.streak} day${me.streak === 1 ? "" : "s"}`} />
          </dl>
        ) : (
          <p className="rounded-[20px] bg-panel-2 p-4 text-[16px] text-fog">Your numbers couldn&apos;t be loaded.</p>
        )}

        {me.handle ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            {me.knows.friends ? <FriendsDialog userId={me.id} followers={me.followers} following={me.following} /> : null}
            <Link
              href={`/u/${me.handle}`}
              onClick={() => panel.current?.close()}
              className="flex min-h-11 items-center text-[16px] font-semibold underline underline-offset-4"
            >
              Public profile
            </Link>
          </div>
        ) : null}

        <div className="-mx-3 flex flex-col">
          <Row icon={UserRoundPen} label="Edit profile" onClick={() => then(openEditProfile)} />
          <Row icon={Settings2} label="Settings" onClick={() => then(openSettings)} />
          <Row icon={UserRoundPlus} label="Invite friends" onClick={() => then(() => openInvite())} />
          <Row icon={Users} label={me.teams.length ? "Your team" : "Make a team"} value={me.teams[0]?.name} onClick={() => then(() => openInvite("team"))} />
          <Row icon={Laptop} label="Connect a computer" href="/connect" onClick={() => panel.current?.close()} />
          <Row icon={LifeBuoy} label="Help" href="/support" />
          <Row icon={LogOut} label="Sign out" onClick={signOut} />
        </div>
        {stuck ? (
          <p role="alert" className="text-[16px]">You&apos;re still signed in. Check your connection and try again.</p>
        ) : null}
        <p className="flex gap-5 text-[15px] text-fog">
          <Link href="/privacy" className="hover:text-bone">Privacy</Link>
          <Link href="/terms" className="hover:text-bone">Terms</Link>
        </p>
      </div>
    </dialog>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse justify-end gap-0.5">
      <dt className="text-[14px] text-fog">{label}</dt>
      <dd className="truncate font-display text-[18px] font-bold tracking-tight tabular">{value}</dd>
    </div>
  );
}

function Row({
  icon: Icon,
  label,
  value,
  href,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  value?: string;
  href?: string;
  onClick?: () => void;
}) {
  const inside = (
    <>
      <Icon size={19} aria-hidden className="shrink-0 text-fog" />
      <span className="shrink-0">{label}</span>
      {value ? <span className="ml-auto truncate pl-4 text-fog">{value}</span> : null}
    </>
  );
  const look = "flex min-h-11 w-full items-center gap-3.5 rounded-xl px-3 text-left text-[16px] font-medium transition-colors hover:bg-panel-2";
  return href ? (
    <Link href={href} onClick={onClick} className={look}>
      {inside}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={look}>
      {inside}
    </button>
  );
}
