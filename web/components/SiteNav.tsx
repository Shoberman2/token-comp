"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

const pageLinks = [
  { href: "/feed", label: "Feed" },
  { href: "/start", label: "How it works" },
  { href: "/developers", label: "For developers" },
];

const never = () => () => {};

/** Members reading a guide or the terms get one way back into the portal. Pages stay the same for everyone else. */
function useSignedIn() {
  return useSyncExternalStore(never, () => /(?:^|;\s*)sb-[^=;]*-auth-token/.test(document.cookie), () => false);
}

/** The public website's nav. The signed-in portal has its own way around: PortalNav. */
export function SiteNav() {
  const pathname = usePathname();
  const signedIn = useSignedIn();
  const menu = useRef<HTMLDialogElement>(null);
  const menuTop = useRef<HTMLDivElement>(null);

  // Open the phone menu with focus on the menu itself, so no ring lands on the close button.
  function openMenu() {
    menu.current?.showModal();
    menuTop.current?.focus();
  }

  // Close the phone menu when the page changes.
  useEffect(() => {
    menu.current?.close();
  }, [pathname]);

  return (
    <>
      <header className="sticky top-0 z-40 bg-ink/85 backdrop-blur-xl backdrop-saturate-150">
        {/* Full width: the name in the left corner, the page links centered across the whole
            window, and the account buttons in the right corner. */}
        <div className="flex h-16 w-full items-center justify-between gap-4 px-5 max-[380px]:gap-1 max-[380px]:px-2 max-[380px]:[&_.font-display]:text-base! md:h-[72px] md:px-8 lg:grid lg:grid-cols-[1fr_auto_1fr] xl:px-10">
          <Link href="/" aria-label="aitokenmaxxing home" className="justify-self-start">
            <Logo size={22} />
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
            {pageLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={pathname === link.href ? "page" : undefined}
                className={`whitespace-nowrap px-3.5 py-2 text-[15px] transition-colors ${
                  pathname === link.href ? "font-semibold text-bone" : "font-medium text-fog hover:text-bone"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="hidden items-center gap-2 justify-self-end lg:flex">
            <ThemeToggle />
            <Account signedIn={signedIn} size="btn-sm" />
          </div>

          <div className="flex items-center gap-1.5 lg:hidden">
            <Link href={signedIn ? "/profile" : "/login?mode=sign-in"} className="btn btn-primary btn-sm">
              {signedIn ? "Open app" : "Sign in"}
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
          </div>
        </div>
      </header>

      {/* The menu below 1024px, where the links don't fit beside the buttons: big links, then Sign in and Sign up at the bottom. */}
      <dialog
        ref={menu}
        aria-label="Menu"
        onClick={(event) => {
          if (event.target === menu.current) menu.current?.close();
        }}
        className="sheet bg-ink text-bone lg:hidden"
      >
        <div className="flex flex-col gap-6 p-6">
          <div ref={menuTop} tabIndex={-1} className="flex items-center justify-between outline-none">
            <Logo size={22} />
            <button type="button" onClick={() => menu.current?.close()} aria-label="Close menu" className="btn btn-soft btn-round">
              <X size={18} />
            </button>
          </div>
          <nav aria-label="Pages" className="flex flex-col">
            {pageLinks.map((link) => (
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
            <Account signedIn={signedIn} size="btn-md" />
          </div>
        </div>
      </dialog>
    </>
  );
}

function Account({ signedIn, size }: { signedIn: boolean; size: string }) {
  if (signedIn) {
    return (
      <Link href="/profile" className={`btn btn-primary ${size}`}>
        Open app
      </Link>
    );
  }
  return (
    <span className="flex items-center gap-1">
      <Link href="/login?mode=sign-in" className={`btn btn-quiet ${size}`}>
        Sign in
      </Link>
      <Link href="/login" className={`btn btn-primary ${size}`}>
        Sign up
      </Link>
    </span>
  );
}
