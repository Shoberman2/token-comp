"use client";

import { useState } from "react";
import { compact, withCommas } from "@/lib/format";
import { walletCards } from "@/lib/wallet";
import { TokenMark } from "./Logo";
import styles from "./home-wallet.module.css";

// A fixed demo week. Switching days keeps the same model under the pointer.
const models = [
  { name: "Grok 4.6", counts: [3482215, 7820335, 1306737, 2020842, 9653904, 4312162, 6215894] },
  { name: "Gemini 3.1 Pro", counts: [11681230, 19165712, 9238604, 6895104, 12747979, 8059011, 13367172] },
  { name: "GPT-6.2 Sol", counts: [15051489, 35732129, 18154245, 29401158, 17718651, 34480132, 27805170] },
  { name: "Claude Opus 5.5", counts: [39143021, 11790821, 28140993, 32560017, 25490311, 44103252, 37214452] },
];
const week = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day, i) => {
  const totals = models.map(({ name, counts }) => ({ name, tokens: counts[i] }));
  const tokens = totals.reduce((sum, m) => sum + m.tokens, 0);
  const cards = walletCards({ day, tokens, models: totals });
  return { day, tokens, cards: models.map((m) => cards.find((c) => c.name === m.name)!) };
});

export function HomeWallet() {
  const [index, setIndex] = useState(6);
  const [active, setActive] = useState<number | null>(3);
  const [exact, setExact] = useState(false);
  const { day, tokens, cards } = week[index];
  const count = exact ? withCommas : compact;
  const toggle = exact ? "Round counts" : "Show exact counts";

  return (
    <div role="group" aria-label="Example daily wallet" className={styles.wallet}>
      <div className={styles.deck}>
        {cards.map((card, i) => (
          <button
            key={card.name}
            type="button"
            className={styles.pass}
            aria-expanded={active === i}
            aria-label={`${card.name}, ${withCommas(card.tokens)} tokens, ${card.share} of daily usage`}
            onClick={() => setActive(active === i ? null : i)}
            style={{ background: card.stock.paper, color: card.stock.ink }}
          >
            <span className={styles.label}>
              <span>{card.name}</span>
              <span>{count(card.tokens)}</span>
            </span>
            <span className={styles.share} aria-hidden>
              <strong>{card.share}</strong>of daily usage
            </span>
            <svg viewBox="0 0 245 225" className={styles.art} aria-hidden>
              {card.layers.map(({ d, dx, dy, shadow, shade, face, edge }, layer) => (
                <g key={layer}>
                  <path d={d} transform={`translate(${dx} ${dy})`} fill={shadow} />
                  <path d={d} fill={layer < card.faint ? shade : face} stroke={edge} strokeWidth={1.15} />
                </g>
              ))}
            </svg>
          </button>
        ))}
      </div>
      <div className={styles.controls}>
        <div className={styles.total}>
          <TokenMark size={23} />
          <span>Example wallet</span>
          <strong aria-live="polite" aria-atomic="true">
            <span className="sr-only">{day} </span>
            {count(tokens)} tokens
          </strong>
        </div>
        <div
          className={styles.days}
          role="group"
          aria-label="Choose an example day"
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
            const current = buttons.indexOf(event.target as HTMLButtonElement);
            const step = event.key === "ArrowLeft" ? -1 : 1;
            const next = (current + step + buttons.length) % buttons.length;
            setIndex(next);
            buttons[next].focus();
          }}
        >
          {week.map((entry, i) => (
            <button key={entry.day} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>
              {entry.day}
            </button>
          ))}
        </div>
        <button className={styles.precision} type="button" onClick={() => setExact(!exact)}>
          {toggle}
        </button>
      </div>
    </div>
  );
}
