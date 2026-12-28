"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { onReturn } from "@/lib/on-return";

// Apart from AuthWatch, so the website doesn't load the sign-in library.

// Long sessions are cut into .0, .1 and so on. The verifier of a sign-in under way is not a session.
const hasSession = () => /(?:^|;\s*)sb-[^=;]*-auth-token(?:\.\d+)?=/.test(document.cookie);

/** The website, open in a tab while someone signs in in another: it makes way for the portal. */
export function WatchVisitor() {
  const pathname = usePathname();
  // A session that was there before and didn't count (expired, say) is no reason to load again.
  const before = useRef<boolean | null>(null);

  useEffect(() => {
    before.current ??= hasSession();
    const check = () => {
      const now = hasSession();
      if (now && !before.current) window.location.reload();
      before.current = now;
    };
    check();
    return onReturn(check);
  }, [pathname]);

  return null;
}
