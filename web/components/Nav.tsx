"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Menu, Trophy, User, X } from "lucide-react";
import { Avatar } from "./Avatar";
import { InviteDialog, openInvite } from "./InviteDialog";
import { Logo } from "./Logo";
import { StreakChip } from "./StreakChip";
import { ThemeToggle } from "./ThemeToggle";
import type { Profile } from "@/lib/types";

// The page links in the middle of the bar. Ranks need an account, so visitors don't see it.
// Your profile is the avatar on the right, so it isn't a link here.
const pageLinks = [
  { href: "/feed", label: "Feed", membersOnly: false },
  { href: "/leaderboard", label: "Ranks", membersOnly: true },
  { href: "/start", label: "How it works", membersOnly: false },
  { href: "/developers", label: "For developers", membersOnly: false },
];

// The phone tab bar is for members using the app.
const tabs = [
  { href: "/feed", label: "Feed", icon: <Home size={20} /> },
  { href: "/leaderboard", label: "Ranks", icon: <Trophy size={20} /> },
  { href: "/profile", label: "Profile", icon: <User size={20} /> },
];

export function Nav() {
  const pathname = usePathname();
  // The home page is marketing: no streak badge and no app tab bar covering its buttons.
  const isHome = pathname === "/";
  // Signing in and connecting a computer are a single task: no app tab bar over their buttons.
  const isTask = pathname === "/login" || pathname === "/connect";
  const [profile, setProfile] = useState<Profile | null>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const menuTop = useRef<HTMLDivElement>(null);

  // Open the phone menu with focus on the menu itself, so no ring lands on the close button.
  function openMenu() {
    menu.current?.showModal();
    menuTop.current?.focus();
  }

  useEffect(() => {
    let alive = true;
    fetch("/api/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (alive && data?.profile) setProfile(data.profile as Profile);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Close the phone menu when the page changes.
  useEffect(() => {
    menu.current?.close();
  }, [pathname]);

  const shown = pageLinks.filter((link) => !link.membersOnly || profile);

  return (
    <>
      <header className="sticky top-0 z-40 bg-ink/85 backdrop-blur-xl backdrop-saturate-150">
        {/* Full width: the name in the left corner, the page links centered across the whole
            window, and the account buttons in the right corner. */}
        <div
          className={`flex h-16 w-full items-center justify-between gap-4 px-5 md:grid md:h-[72px] md:grid-cols-[1fr_auto_1fr] md:px-8 xl:px-10 ${
            isHome ? "max-[380px]:gap-1 max-[380px]:px-2 max-[380px]:[&_.font-display]:text-base!" : ""
          }`}
        >
          <Link href="/" aria-label="aitokenmaxxing home" className="justify-self-start">
            <Logo size={22} />
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            {shown.map((link) => (
              <DesktopLink key={link.href} href={link.href} active={pathname === link.href}>
                {link.label}
              </DesktopLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2 justify-self-end md:flex">
            {isHome ? null : <StreakChip />}
            <ThemeToggle />
            {profile ? (
              <>
                {isHome ? (
                  <Link href="/feed" className="btn btn-primary btn-sm">
                    Open feed
                  </Link>
                ) : (
                  <button type="button" onClick={() => openInvite()} className="btn btn-soft btn-sm">
                    Invite
                  </button>
                )}
                <Link
                  href="/profile"
                  aria-label="Your profile"
                  className="ml-1 rounded-full transition hover:opacity-85"
                >
                  <Avatar name={profile.displayName} handle={profile.handle} src={profile.avatarUrl} size={36} />
                </Link>
              </>
            ) : (
              <span className="flex items-center gap-1">
                <Link href="/login?mode=sign-in" className="btn btn-quiet btn-sm">
                  Sign in
                </Link>
                <Link href="/login" className="btn btn-primary btn-sm">
                  Sign up
                </Link>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 md:hidden">
            {profile ? (
              <>
                {isHome ? null : <StreakChip />}
                <ThemeToggle />
                {isHome ? (
                  <Link href="/feed" className="btn btn-primary btn-sm">
                    Open feed
                  </Link>
                ) : (
                  <button type="button" onClick={() => openInvite()} className="btn btn-soft btn-sm">
                    Invite
                  </button>
                )}
              </>
            ) : (
              <>
                <Link href="/login?mode=sign-in" className="btn btn-primary btn-sm">
                  Sign in
                </Link>
                <button
                  type="button"
                  onClick={openMenu}
                  aria-label="Open menu"
                  aria-haspopup="dialog"
                  className="btn btn-quiet btn-round"
                >
                  <Menu size={22} />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {profile ? <InviteDialog joinCode={profile.joinCode} handle={profile.handle} /> : null}

      {/* Phone menu for visitors: big links, then Sign in and Sign up at the bottom. */}
      {profile ? null : (
        <dialog
          ref={menu}
          aria-label="Menu"
          onClick={(event) => {
            if (event.target === menu.current) menu.current?.close();
          }}
          className="sheet bg-ink text-bone md:hidden"
        >
          <div className="flex flex-col gap-6 p-6">
            <div ref={menuTop} tabIndex={-1} className="flex items-center justify-between outline-none">
              <Logo size={22} />
              <button
                type="button"
                onClick={() => menu.current?.close()}
                aria-label="Close menu"
                className="btn btn-soft btn-round"
              >
                <X size={18} />
              </button>
            </div>
            <nav aria-label="Pages" className="flex flex-col">
              {shown.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => menu.current?.close()}
                  aria-current={pathname === link.href ? "page" : undefined}
                  className="flex min-h-14 items-center font-display text-[26px] font-bold tracking-[-0.02em]"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
            <div className="flex items-center justify-between gap-3">
              <ThemeToggle />
              <div className="flex gap-2">
                <Link href="/login?mode=sign-in" onClick={() => menu.current?.close()} className="btn btn-soft btn-md">
                  Sign in
                </Link>
                <Link href="/login" onClick={() => menu.current?.close()} className="btn btn-primary btn-md">
                  Sign up
                </Link>
              </div>
            </div>
          </div>
        </dialog>
      )}

      {profile ? (
        <nav
          className={`fixed inset-x-0 bottom-0 z-50 md:hidden ${isHome || isTask ? "hidden" : ""}`}
          aria-label="Mobile navigation"
        >
          <div className="mx-auto max-w-2xl px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-2">
            <div className="glass-blur grid grid-cols-3 rounded-full p-1 shadow-[0_10px_32px_-18px_rgba(0,0,0,0.6)]">
              {tabs.map((tab) => (
                <TabLink
                  key={tab.href}
                  href={tab.href}
                  active={isTabActive(pathname, tab.href)}
                  icon={tab.icon}
                  label={tab.label}
                />
              ))}
            </div>
          </div>
        </nav>
      ) : null}
    </>
  );
}

function isTabActive(pathname: string, href: string) {
  if (href === "/profile") return pathname === "/profile" || pathname.startsWith("/u/");
  return pathname === href;
}

function DesktopLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`px-3.5 py-2 text-[15px] transition-colors ${
        active ? "font-semibold text-bone" : "font-medium text-fog hover:text-bone"
      }`}
    >
      {children}
    </Link>
  );
}

function TabLink({
  href,
  active,
  icon,
  label,
}: {
  href: string;
  active: boolean;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex h-14 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition-colors ${
        active ? "bg-bone text-ink" : "text-dim hover:text-fog"
      }`}
    >
      {icon}
      {label}
    </Link>
  );
}
