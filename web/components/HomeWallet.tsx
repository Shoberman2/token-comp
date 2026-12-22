"use client";

import { useState } from "react";
import { compact, withCommas } from "@/lib/format";
import { day } from "@/lib/home-demo";
import { walletCards } from "@/lib/wallet";
import styles from "./home-wallet.module.css";

const cards = walletCards({
  day: "",
  tokens: day.reduce((sum, m) => sum + m.tokens, 0),
  models: day.map(({ name, tokens }) => ({ name, tokens })),
});

export function HomeWallet() {
  const [active, setActive] = useState(cards.length - 1);

  return (
    <div role="group" aria-label="Daily wallet" className={`${styles.wallet} ${styles.deck}`}>
      {cards.map((card, i) => (
        <button
          key={card.name}
          type="button"
          className={styles.pass}
          aria-expanded={active === i}
          aria-label={`${card.name}, ${withCommas(card.tokens)} tokens, ${card.share} of the day`}
          onClick={() => setActive(i)}
          style={{ background: card.stock.paper, color: card.stock.ink }}
        >
          <span className={styles.label}>
            <span>{card.name}</span>
            <span>{compact(card.tokens)}</span>
          </span>
          <span className={styles.share} aria-hidden>
            {card.share}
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
  );
}
