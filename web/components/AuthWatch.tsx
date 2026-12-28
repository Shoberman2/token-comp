"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { onReturn } from "@/lib/on-return";
import { loadClient } from "@/lib/supabase/on-demand";

const sessionCookies = () => document.cookie.split("; ").filter((cookie) => cookie.startsWith("sb-")).sort().join();

/**
 * The portal stays up while someone moves between its pages, so it has to notice when they sign out
 * or in as somebody else in another tab. Renders nothing.
 */
export function WatchAccount({ id }: { id: string }) {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    let gone = false;
    const before = sessionCookies();
    let unsubscribe = () => {};
    const leave = (now: string | null) => {
      if (gone || now === id) return;
      gone = true;
      if (now) window.location.reload();
      else window.location.assign("/login?mode=sign-in");
    };
    async function check() {
      const { data, error } = await (await loadClient()).auth.getSession();
      if (!error) leave(data.session?.user.id ?? null);
    }
    // Offline, say. The next return to this tab tries again.
    const look = () => void check().catch(() => {});
    // The server decided a moment ago that this is the right person. Look again on the next page.
    if (first.current) first.current = false;
    else look();
    loadClient()
      .then(({ auth }) => {
        if (gone) return;
        const { data } = auth.onAuthStateChange((event, session) => {
          if (event === "SIGNED_OUT") leave(null);
          else if (event === "SIGNED_IN") leave(session?.user.id ?? null);
        });
        unsubscribe = () => data.subscription.unsubscribe();
        // Signed out, or in as somebody else, while the library was on its way.
        if (sessionCookies() !== before) look();
      })
      .catch(() => {});
    const stop = onReturn(look);
    return () => {
      gone = true;
      unsubscribe();
      stop();
    };
  }, [id, pathname]);

  return null;
}
