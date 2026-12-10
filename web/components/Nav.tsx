"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Trophy, User } from "lucide-react";
import { Logo } from "./Logo";
import { StreakChip } from "./StreakChip";
import { ThemeToggle } from "./ThemeToggle";
import type { Profile } from "@/lib/types";

const links = [
  { href: "/feed", label: "Feed", icon: <Home size={20} /> },
  { href: "/leaderboard", label: "Ranks", icon: <Trophy size={20} /> },
  { href: "/profile", label: "Profile", icon: <User size={20} /> },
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

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-ink/95 backdrop-blur">
        {/* On a computer the bar is wider than the page column and split into three columns
            (logo | links | actions), so the links stay centered without ever running into the
            name on the left or the streak badge and Account button on the right. */}
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-5 md:grid md:grid-cols-[1fr_auto_1fr]">
          <Link href="/" aria-label="aitokenmaxxing home" className="justify-self-start">
            <Logo size={22} />
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            {links.map((link) => (
              <DesktopLink key={link.href} href={link.href} active={isActive(pathname, link.href)}>
                {link.label}
              </DesktopLink>
            ))}
            <DesktopLink href="/developers" active={pathname === "/developers"}>
              For developers
            </DesktopLink>
          </nav>

          <div className="hidden items-center gap-2.5 justify-self-end md:flex">
            <ThemeToggle />
            {isHome ? null : <StreakChip />}
            {profile ? (
              <Link
                href="/profile"
                className="rounded-(--radius-control) border border-line px-3.5 py-1.5 text-sm font-semibold text-fog transition hover:border-smoke hover:text-bone"
              >
                Account
              </Link>
            ) : (
              <>
                <Link
                  href="/login?mode=sign-in"
                  className="rounded-(--radius-control) px-2.5 py-1.5 text-sm font-semibold text-fog transition hover:text-bone"
                >
                  Sign in
                </Link>
                <Link
                  href="/login"
                  className="rounded-(--radius-control) bg-bone px-3.5 py-1.5 text-sm font-bold text-ink transition hover:opacity-90"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <ThemeToggle />
            {isHome ? (
              // The hero's "Start burning" button is the way in for new people, so on a phone the
              // bar's one button serves people who already have an account.
              <Link
                href={profile ? "/feed" : "/login?mode=sign-in"}
                className="whitespace-nowrap rounded-(--radius-control) bg-bone px-3.5 py-1.5 text-sm font-bold text-ink transition hover:opacity-90"
              >
                {profile ? "Open feed" : "Sign in"}
              </Link>
            ) : (
              <StreakChip />
            )}
          </div>
        </div>
      </header>

      <nav className={`fixed inset-x-0 bottom-0 z-50 md:hidden ${isHome || isAuth ? "hidden" : ""}`} aria-label="Mobile navigation">
        <div className="mx-auto max-w-2xl px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-2">
          <div className="glass-blur grid grid-cols-3 rounded-card p-1 shadow-[0_10px_32px_-18px_rgba(0,0,0,0.9)]">
            {links.map((link) => (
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
      className={`rounded-(--radius-control) px-3 py-1.5 text-sm font-semibold transition ${
        active ? "bg-panel-2 text-bone" : "text-fog hover:text-bone"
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
      className={`flex h-14 flex-col items-center justify-center gap-0.5 rounded-[12px] text-[10px] font-semibold transition-colors ${
        active ? "bg-bone text-ink" : "text-dim hover:text-fog"
      }`}
    >
      {icon}
      {label}
    </Link>
  );
}
