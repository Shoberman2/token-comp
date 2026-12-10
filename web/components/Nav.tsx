"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Trophy, User } from "lucide-react";
import { Avatar } from "./Avatar";
import { InviteDialog, openInvite } from "./InviteDialog";
import { Logo } from "./Logo";
import { StreakChip } from "./StreakChip";
import { ThemeToggle } from "./ThemeToggle";
import type { Profile } from "@/lib/types";

const links = [
  { href: "/feed", label: "Feed", icon: <Home size={20} />, membersOnly: false },
  // Ranks need an account, so signed-out visitors don't see the link.
  { href: "/leaderboard", label: "Ranks", icon: <Trophy size={20} />, membersOnly: true },
  { href: "/profile", label: "Profile", icon: <User size={20} />, membersOnly: false },
];

export function Nav() {
  const pathname = usePathname();
  // The home page is marketing: no streak badge and no app tab bar covering its buttons.
  const isHome = pathname === "/";
  // The sign-in page is a single task: no app tab bar over its buttons.
  const isAuth = pathname === "/login";
  const [profile, setProfile] = useState<Profile | null>(null);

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

  const shown = links.filter((link) => !link.membersOnly || profile);

  return (
    <>
      <header className="sticky top-0 z-40 bg-ink/85 backdrop-blur-xl backdrop-saturate-150">
        {/* On a computer the bar is split into three columns (logo | links | actions), so the
            links stay centered without running into the name or the buttons. */}
        <div className="page flex h-16 items-center justify-between gap-4 md:grid md:h-[72px] md:grid-cols-[1fr_auto_1fr]">
          <Link href="/" aria-label="aitokenmaxxing home" className="justify-self-start">
            <Logo size={22} />
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            {shown.map((link) => (
              <DesktopLink key={link.href} href={link.href} active={isActive(pathname, link.href)}>
                {link.label}
              </DesktopLink>
            ))}
            <DesktopLink href="/developers" active={pathname === "/developers"}>
              For developers
            </DesktopLink>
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
            {isHome ? null : <StreakChip />}
            <ThemeToggle />
            {isHome ? (
              // The hero's "Start burning" button is the way in for new people, so on a phone the
              // bar's one button serves people who already have an account.
              <Link href={profile ? "/feed" : "/login?mode=sign-in"} className="btn btn-primary btn-sm">
                {profile ? "Open feed" : "Sign in"}
              </Link>
            ) : profile ? (
              <button type="button" onClick={() => openInvite()} className="btn btn-soft btn-sm">
                Invite
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {profile ? <InviteDialog joinCode={profile.joinCode} handle={profile.handle} /> : null}

      <nav className={`fixed inset-x-0 bottom-0 z-50 md:hidden ${isHome || isAuth ? "hidden" : ""}`} aria-label="Mobile navigation">
        <div className="mx-auto max-w-2xl px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-2">
          <div
            className="glass-blur grid rounded-full p-1 shadow-[0_10px_32px_-18px_rgba(0,0,0,0.6)]"
            style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}
          >
            {shown.map((link) => (
              <TabLink
                key={link.href}
                href={link.href}
                active={isActive(pathname, link.href)}
                icon={link.icon}
                label={link.label}
              />
            ))}
          </div>
        </div>
      </nav>
    </>
  );
}

function isActive(pathname: string, href: string) {
  if (href === "/profile") return pathname === "/profile" || pathname.startsWith("/u/");
  return pathname === href;
}

function DesktopLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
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
