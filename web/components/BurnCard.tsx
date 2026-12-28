"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { compact, usd, estimateCost } from "@/lib/format";
import { Ago } from "./Ago";
import { Avatar } from "./Avatar";
import { ModerationActions } from "./ModerationActions";
import { ShareButton } from "./ShareButton";
import type { Burn } from "@/lib/types";

/** Cards below the screen fade up as they are scrolled to. Those already on it are left alone. */
function useFadeUp(index: number) {
  const ref = useRef<HTMLElement>(null);
  const [delay] = useState(Math.min(index, 6) * 40);

  useEffect(() => {
    const card = ref.current;
    if (!card || card.getBoundingClientRect().top < window.innerHeight) return;
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        seen.disconnect();
        card.style.opacity = "";
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        card.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], {
          duration: 300,
          delay,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "backwards",
        });
      },
      { rootMargin: "-60px" },
    );
    card.style.opacity = "0";
    seen.observe(card);
    return () => {
      seen.disconnect();
      card.style.opacity = "";
    };
  }, [delay]);

  return ref;
}

export function BurnCard({
  burn, index = 0, viewerId, onModerated,
}: {
  burn: Burn;
  index?: number;
  viewerId?: string | null;
  onModerated?: (action: "report" | "block") => void;
}) {
  const router = useRouter();
  const card = useFadeUp(index);
  const [notice, setNotice] = useState("");

  const cost = burn.cost ?? estimateCost(burn.tokens);
  // A synced day is drawn as a wallet whose pocket already holds the total; an upload is a photo.
  const wallet = burn.imageUrl.includes("/api/burn-card/");
  const image = wallet ? `${burn.imageUrl}${burn.imageUrl.includes("?") ? "&" : "?"}fit=web` : burn.imageUrl;
  return (
    <article
      ref={card}
      className="glass card-hover overflow-hidden rounded-[24px]"
    >
      <div className="relative z-10 flex items-center">
        <Link href={`/u/${burn.handle}`} className="flex min-w-0 flex-1 items-center gap-3 px-5 py-4">
          <Avatar name={burn.displayName} handle={burn.handle} src={burn.avatarUrl} size={40} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-semibold text-bone">{burn.displayName}</div>
            <div className="truncate text-[14px] text-fog">@{burn.handle}</div>
          </div>
          <div className="text-[14px] text-dim"><Ago at={burn.createdAt} /></div>
        </Link>
        {burn.userId && burn.userId !== viewerId && (
          <div className="mr-2">
            <ModerationActions burnId={burn.id} userId={burn.userId} handle={burn.handle} onComplete={(action) => {
              if (onModerated) onModerated(action);
              else if (action === "block") router.replace("/feed");
              else {
                setNotice("Report sent.");
                router.refresh();
              }
            }} />
          </div>
        )}
      </div>
      {notice && <p role="status" className="px-4 pb-3 text-fog">{notice}</p>}

      {/* The screenshot is the hero */}
      <Link
        href={`/b/${burn.id}`}
        aria-label={`Open ${burn.displayName}'s burn`}
        // The pocket's black, so the total shows while the wallet picture loads.
        className={`relative block overflow-hidden ${wallet ? "bg-[#101014]" : "bg-ink"}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image}
          alt={`${burn.displayName}'s token usage`}
          className={`${wallet ? "aspect-square" : "aspect-[4/5]"} w-full object-cover sm:aspect-[4/3]`}
          loading={index === 0 ? "eager" : "lazy"}
          fetchPriority={index === 0 ? "high" : undefined}
        />
        {wallet ? null : (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
        )}
        <div className={`absolute inset-x-0 bottom-0 flex items-end justify-between ${wallet ? "px-[6%] pb-[5%]" : "p-4"}`}>
          <div>
            <div className="font-display text-[36px] font-bold leading-none text-white">
              {compact(burn.tokens)}
            </div>
            <div className="mt-1 text-xs text-white/60">tokens · {usd(cost)}</div>
          </div>
          {burn.model && !wallet ? (
            <span className="max-w-[42%] truncate text-right text-[11px] font-medium text-white/65">
              {burn.model}
            </span>
          ) : null}
        </div>
      </Link>

      {burn.caption ? (
        <p className="px-5 pt-4 text-[15px]">
          <span className="font-semibold text-bone">@{burn.handle}</span>{" "}
          <span className="text-fog">{burn.caption}</span>
        </p>
      ) : (
        <div className="h-1" />
      )}

      <div className="flex items-center justify-between gap-3 px-5 py-3">
        <Link href={`/b/${burn.id}`} className="text-[15px] font-semibold text-fog transition hover:text-bone">
          View daily burn
        </Link>
        <ShareButton
          path={`/b/${burn.id}`}
          title={`${burn.displayName}'s daily burn`}
          text={`@${burn.handle} burned ${compact(burn.tokens)} AI tokens today.`}
        />
      </div>
    </article>
  );
}
