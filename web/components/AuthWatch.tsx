"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { onReturn } from "@/lib/on-return";
import { createClient } from "@/lib/supabase/client";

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
