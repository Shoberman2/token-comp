"use client";

import Link from "next/link";
import { Share, UserPlus } from "lucide-react";
import { useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { compact, withCommas } from "@/lib/format";
import { localDateKey, walletCards, walletWeek, type WalletCard, type WalletDay } from "@/lib/wallet";
import { openInvite } from "./InviteDialog";
import { WalletShare } from "./WalletShare";
import "./daily-wallet.css";

function subscribe(change: () => void) {
  const timer = window.setInterval(change, 60_000);
  window.addEventListener("focus", change);
  window.addEventListener("burnt-theme-change", change);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", change);
    window.removeEventListener("burnt-theme-change", change);
  };
}

function Fold({ card }: { card: WalletCard }) {
  return (
    <span className="wm-art" aria-hidden="true">
      <svg viewBox="0 0 245 225">
        {card.layers.map(({ d, dx, dy, shadow, shade, face, edge }, i) => (
          <g key={i} style={{ "--layer": i } as CSSProperties}>
            <path d={d} transform={`translate(${dx} ${dy})`} fill={shadow} />
            <path d={d} fill={i < card.faint ? shade : face} stroke={edge} strokeWidth={1.15} />
          </g>
        ))}
      </svg>
    </span>
  );
}

export function DailyWallet({ days, todayKey }: { days: WalletDay[]; todayKey: string }) {
  const today = useSyncExternalStore(
    subscribe,
    () => localDateKey(new Date()),
    () => todayKey,
  );
  const siteNight = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.theme === "dark",
    () => false,
  );
  const [theme, setTheme] = useState<boolean>();
  const [exact, setExact] = useState(false);
  const [selected, setSelected] = useState<string>();
  const [open, setOpen] = useState<string | null>();
  const [sharing, setSharing] = useState(false);
  const rail = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ id: number; x: number; y: number } | null>(null);
  const suppressUntil = useRef(0);
  const night = theme ?? siteNight;
  const week = walletWeek(today);
  const latest = week.findLastIndex((d) => days.some((entry) => entry.day === d.key));
  const chosen = week.findIndex((d) => d.key === selected);
  const index = chosen >= 0 ? chosen : latest >= 0 ? latest : 6;
  const date = week[index];
  const day = days.find((d) => d.day === date.key);
  const cards = day ? walletCards(day) : [];
  const front = open === null || cards.some((c) => c.name === open) ? open : cards.at(-1)?.name;
  const count = exact ? withCommas : compact;
  const toggle = exact ? "Round counts" : "Show exact counts";

  function choose(next: number) {
    if (!week[next] || next === index) return;
    setSelected(week[next].key);
    if (rail.current?.contains(document.activeElement)) rail.current.querySelectorAll("button")[next].focus();
  }

  return (
    <div className="wallet-wrap">
      <section
        aria-label="Your daily token wallet"
        className="daily-wallet"
        data-night={night || undefined}
        data-exact={exact || undefined}
        onKeyDown={(e) => {
          if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
          if (e.key === "Escape") setOpen(null);
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            choose(index + (e.key === "ArrowRight" ? 1 : -1));
          }
        }}
      >
        <div className="wm-top">
          <h2>Daily Wallet</h2>
          <button type="button" className="wm-control" onClick={() => setTheme(!night)}>
            {night ? "Light mode" : "Dark mode"}
          </button>
        </div>
        <div className="wm-days" role="group" aria-label="Last seven days" ref={rail}>
          {week.map((d, i) => (
            <button
              type="button"
              key={d.key}
              className="wm-day"
              aria-pressed={i === index}
              aria-label={(i === 6 ? "Today, " : "") + d.label}
              onClick={() => choose(i)}
            >
              {d.wd}
              <span>{d.day}</span>
            </button>
          ))}
        </div>
        {!day ? (
          <div className="wm-empty" role="status">
            No usage synced for {date.label}.<Link href="/start">Sync this computer</Link>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="wm-total"
              onClick={() => setExact(!exact)}
              aria-label={`${withCommas(day.tokens)} tokens used ${date.when}. ${toggle}`}
            >
              <strong key={date.key} data-long={day.tokens >= 1e10 || undefined}>
                {count(day.tokens)}
              </strong>
              <span>tokens used {date.when}</span>
            </button>
            <div
              className="wm-pile"
              role="group"
              aria-label="Tokens used by model"
              onPointerDown={(e) => {
                if (e.isPrimary && e.button === 0)
                  gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
              }}
              onPointerCancel={() => {
                gesture.current = null;
              }}
              onPointerUp={(e) => {
                const start = gesture.current;
                if (start?.id !== e.pointerId) return;
                gesture.current = null;
                const dx = e.clientX - start.x;
                if (Math.abs(dx) > Math.max(42, Math.abs(e.clientY - start.y) * 1.5)) {
                  suppressUntil.current = performance.now() + 280;
                  choose(index - Math.sign(dx));
                }
              }}
            >
              {cards.map((card) => (
                <button
                  type="button"
                  className="wm-pass"
                  key={card.name}
                  aria-expanded={front === card.name}
                  aria-label={`${card.name}, ${withCommas(card.tokens)} tokens, ${card.share} of daily usage`}
                  title={card.name}
                  style={{ "--text": card.stock.ink, "--stock": card.stock.paper } as CSSProperties}
                  onClick={() => {
                    if (performance.now() >= suppressUntil.current)
                      setOpen(front === card.name ? null : card.name);
                  }}
                >
                  <span className="wm-pass-name">
                    <span>{card.name}</span>
                    <span className="wm-amt" key={date.key}>
                      {count(card.tokens)}
                    </span>
                  </span>
                  <Fold card={card} />
                  <span className="wm-data">
                    <span className="wm-percent">{card.share}</span>of daily usage
                  </span>
                </button>
              ))}
            </div>
            <span role="status" className="wm-reader">
              {withCommas(day.tokens)} tokens used {date.when}
            </span>
          </>
        )}
        <div className="wm-foot">
          <span>{date.stamp}</span>
          {day && (
            <button type="button" onClick={() => setExact(!exact)}>
              {toggle}
            </button>
          )}
        </div>
        <div className="wm-actions">
          {day && (
            <button className="wm-share" type="button" onClick={() => setSharing(true)}>
              <Share size={17} aria-hidden /> Share day
            </button>
          )}
          <button type="button" onClick={() => openInvite()}>
            <UserPlus size={18} aria-hidden /> Invite friends
          </button>
        </div>
      </section>
      {sharing && day && (
        <WalletShare
          key={day.day}
          day={day}
          stamp={date.stamp}
          front={front}
          exact={exact}
          night={night}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  );
}
