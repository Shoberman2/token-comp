"use client";

import { useState } from "react";

export function FollowButton({
  handle,
  initialFollowing = false,
  size = "md",
  onChange,
}: {
  handle: string;
  initialFollowing?: boolean;
  size?: "sm" | "md";
  onChange?: (following: boolean) => void;
}) {
  const [following, setFollowing] = useState(initialFollowing);
  // The page can look again and find a newer answer.
  const [given, setGiven] = useState(initialFollowing);
  if (given !== initialFollowing) {
    setGiven(initialFollowing);
    setFollowing(initialFollowing);
  }
  const [busy, setBusy] = useState(false);

  async function toggle() {
    const next = !following;
    setFollowing(next);
    setBusy(true);
    try {
      const res = await fetch("/api/follow", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ following: handle, on: next }),
      });
      if (res.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent(`/u/${handle}`)}`;
        return;
      }
      if (!res.ok) throw new Error("Could not update follow.");
      onChange?.(next);
    } catch {
      setFollowing(!next);
    } finally {
      setBusy(false);
    }
  }

  const pad = size === "sm" ? "btn-sm" : "btn-md";

  return (
    <button
      onClick={toggle}
      disabled={busy}
      className={`btn ${pad} ${following ? "btn-soft" : "btn-primary"}`}
    >
      {following ? "Following" : "Follow"}
    </button>
  );
}
