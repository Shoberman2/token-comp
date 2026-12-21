"use client";

import { useEffect, useRef } from "react";
import { compact, withCommas } from "@/lib/format";
import { friends, stock } from "@/lib/home-demo";
import styles from "./home-friends.module.css";

/** Plays a picture once, the first time it scrolls into view. Without motion it is simply finished. */
function usePlayOnce<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < innerHeight) return;
    el.dataset.wait = "";
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        delete el.dataset.wait;
      },
      { threshold: 0.4 },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return ref;
}

const most = Math.max(...friends.map((f) => f.total));

/** Three friends' wallets. The more someone burned, the higher their cards stand. */
export function FriendWallets() {
  const ref = usePlayOnce<HTMLDivElement>();
  const label = friends
    .map((f) => `${f.name}, ${withCommas(f.total)} tokens: ${f.models.map((m) => `${m.name} ${compact(m.tokens)}`).join(", ")}`)
    .join(". ");
  return (
    <div ref={ref} role="img" aria-label={label} className={styles.wallets}>
      {friends.map((f, n) => (
        <div key={f.name} className={styles.wallet} style={{ "--n": n } as React.CSSProperties}>
          <div className={styles.cards} style={{ height: `${(f.total / most) * 100}%` }}>
            {f.models.map((m) => (
              <div
                key={m.name}
                className={styles.card}
                style={{ flexGrow: m.tokens / f.total, background: stock(m.name).paper, color: stock(m.name).ink }}
              >
                <span>{m.name}</span>
                <span>{compact(m.tokens)}</span>
              </div>
            ))}
          </div>
          <div className={styles.pocket}>
            <strong>{compact(f.total)}</strong>
            <span>{f.name}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

const week = ["Claude", "GPT", "Gemini", "Claude", "GPT", "Gemini", "Claude"];

/** A friend's nudge, and the seventh day landing after it. */
export function StreakPicture() {
  const ref = usePlayOnce<HTMLDivElement>();
  return (
    <div ref={ref} role="img" aria-label="Alex nudged you to sync. A 7 day streak." className={styles.streak}>
      <div className={styles.nudge}>
        <span>Alex nudged you</span>
        <span className={styles.sync}>Sync now</span>
      </div>
      <div className={styles.days}>
        {week.map((m, i) => (
          <span key={i} style={{ background: stock(m).paper, color: stock(m).ink }}>
            {i === 6 ? "7 days" : null}
          </span>
        ))}
      </div>
    </div>
  );
}

/** The invite someone sends, as it looks in the app. */
export function InvitePicture() {
  return (
    <div role="img" aria-label="An invite from @shoberman2: What’s your top model today?" className={styles.invite}>
      <span style={{ background: stock("GPT").paper }} />
      <span style={{ background: stock("Gemini").paper }} />
      <div style={{ background: stock("Claude").paper, color: stock("Claude").ink }}>
        <span>@shoberman2</span>
        <strong>What’s your top model today?</strong>
      </div>
    </div>
  );
}
