"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChartNoAxesColumn, Flame, House, Trophy, Users, type LucideIcon } from "lucide-react";
import { Avatar } from "../Avatar";
import { InviteDialog, openInvite } from "../InviteDialog";
import { Logo } from "../Logo";
import { AccountPanel } from "./AccountPanel";
import { EditProfile } from "./EditProfile";
import { Settings } from "./Settings";
import type { Account } from "@/lib/types";

const places: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/profile", label: "Usage", icon: ChartNoAxesColumn },
  { href: "/feed", label: "Feed", icon: House },
  { href: "/leaderboard", label: "Ranks", icon: Trophy },
];

export function PortalNav({ me }: { me: Account }) {
  const pathname = usePathname();
  const router = useRouter();
  const last = useRef(pathname);
  const panel = useRef<HTMLDialogElement>(null);
  // Connecting a computer is a single task: no tabs over its buttons.
  const isTask = pathname === "/connect";

  useEffect(() => {
    if (last.current === pathname) return;
    // A new page is never left behind a pop-up.
    for (const open of document.querySelectorAll<HTMLDialogElement>("dialog[open]")) open.close();
    // This nav stays while pages change. After connecting a computer or joining a team it has old news.
    if (/^\/(?:connect$|orgs\/)/.test(last.current)) router.refresh();
    last.current = pathname;
  }, [pathname, router]);

  // Shows what is known at once, and the newest numbers a moment later.
  function openPanel() {
    panel.current?.showModal();
    router.refresh();
  }

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col justify-between overflow-y-auto bg-panel-2 px-4 pb-6 pt-7 lg:flex">
        <div className="flex flex-col gap-9">
          <Link href="/profile" aria-label="aitokenmaxxing, your usage" className="px-3">
            <Logo size={20} />
          </Link>
          <nav aria-label="Main" className="flex flex-col gap-1">
            {places.map((place) => (
              <RailLink key={place.href} {...place} active={pathname === place.href} />
            ))}
            {me.teams.map((team) => (
              <RailLink key={team.slug} href={`/o/${team.slug}`} label={team.name} icon={Users} active={pathname === `/o/${team.slug}`} />
            ))}
          </nav>
        </div>
        <div className="flex flex-col gap-1 pt-8">
          <button type="button" onClick={() => openInvite()} className="btn btn-primary btn-md w-full">
            Invite friends
          </button>
          <button type="button" onClick={() => openInvite("team")} className="btn btn-quiet btn-md w-full">
            {me.teams.length ? "Invite your team" : "Make a team"}
          </button>
        </div>
      </aside>

      <div className="absolute right-5 top-4 z-30 flex items-center gap-3 sm:right-8 lg:fixed lg:right-7 lg:top-8 lg:flex-col lg:gap-2">
        <button
          type="button"
          onClick={openPanel}
          aria-haspopup="dialog"
          aria-label="Your profile and settings"
          className="rounded-full transition hover:opacity-85 lg:order-first"
        >
          <Avatar name={me.displayName} handle={me.handle} src={me.avatarUrl} size={44} />
        </button>
        {me.streak > 0 ? (
          <span
            className={`order-first flex items-center gap-1 whitespace-nowrap text-[14px] font-semibold tabular lg:order-last ${
              me.postedToday ? "text-bone" : "text-fog"
            }`}
            title={me.postedToday ? "Streak locked in for today" : "Sync today to keep your streak"}
          >
            <Flame size={15} aria-hidden />
            {me.streak} day{me.streak === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>

      {isTask ? null : (
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(12px,env(safe-area-inset-bottom))] lg:hidden">
          <div className="mx-auto grid max-w-md grid-cols-3 rounded-full bg-ink p-1 shadow-[0_0_0_1px_var(--line),0_10px_32px_-12px_rgba(0,0,0,0.4)]">
            {places.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={pathname === href ? "page" : undefined}
                className={`flex h-14 flex-col items-center justify-center gap-1 rounded-full text-[13px] font-semibold leading-none transition-colors ${
                  pathname === href ? "bg-bone text-ink" : "text-fog hover:text-bone"
                }`}
              >
                <Icon size={20} aria-hidden />
                {label}
              </Link>
            ))}
          </div>
        </nav>
      )}

      <AccountPanel ref={panel} me={me} />
      <EditProfile me={me} />
      <Settings email={me.email} />
      <InviteDialog joinCode={me.joinCode} handle={me.handle} />
    </>
  );
}

function RailLink({ href, label, icon: Icon, active }: { href: string; label: string; icon: LucideIcon; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[16px] transition-colors ${
        active ? "bg-ink font-semibold text-bone shadow-[0_1px_2px_rgba(0,0,0,0.05)]" : "font-medium text-fog hover:text-bone"
      }`}
    >
      <Icon size={19} aria-hidden className="shrink-0" />
      <span className="truncate">{label}</span>
    </Link>
  );
}
