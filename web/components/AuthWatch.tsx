"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const RETURNS = ["focus", "pageshow", "visibilitychange"] as const;

function onReturn(check: () => void) {
  const seen = () => {
    if (!document.hidden) check();
  };
  for (const name of RETURNS) (name === "visibilitychange" ? document : window).addEventListener(name, seen);
  return () => {
    for (const name of RETURNS) (name === "visibilitychange" ? document : window).removeEventListener(name, seen);
  };
}

/**
 * The portal stays up while someone moves between its pages, so it has to notice when they sign out
 * or in as somebody else in another tab. Renders nothing.
 */
export function WatchAccount({ id }: { id: string }) {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    const auth = createClient().auth;
    let gone = false;
    const leave = (now: string | null) => {
      if (gone || now === id) return;
      gone = true;
      if (now) window.location.reload();
      else window.location.assign("/login?mode=sign-in");
    };
    async function check() {
      const { data, error } = await auth.getSession();
      if (!error) leave(data.session?.user.id ?? null);
    }
    // The server decided a moment ago that this is the right person. Look again on the next page.
    if (first.current) first.current = false;
    else void check();
    const { data } = auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") leave(null);
      else if (event === "SIGNED_IN") leave(session?.user.id ?? null);
    });
    const stop = onReturn(() => void check());
    return () => {
      gone = true;
      data.subscription.unsubscribe();
      stop();
    };
  }, [id, pathname]);

  return null;
}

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
