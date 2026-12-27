import type { CSSProperties, ReactNode } from "react";
import { compact } from "@/lib/format";
import { walletCards, type WalletCard } from "@/lib/wallet";
import styles from "./connect-wallet.module.css";

// Before anything is posted the cards name tools the command reads, one per color, with no numbers.
const tools = walletCards({
  day: "",
  tokens: 10,
  models: ["Grok Build", "Gemini CLI", "Codex", "Claude Code"].map((name, i) => ({ name, tokens: i + 1 })),
});

/**
 * The wallet the site is about, while it is being filled. What to do next is in its pocket. The cards
 * come further out when the computer connects, and turn into the person's own models once it posts.
 */
export function ConnectWallet({
  stage = "ready",
  models,
  children,
}: {
  stage?: "ready" | "connected" | "posted";
  models?: WalletCard[];
  children: ReactNode;
}) {
  const cards = models?.length ? models : tools;
  return (
    <div className={styles.wallet} data-stage={stage}>
      <div className={styles.cards} aria-hidden>
        {cards.map((card, i) => (
          <div
            key={i}
            className={styles.card}
            style={{ "--i": i, background: card.stock.paper, color: card.stock.ink } as CSSProperties}
          >
            <div key={card.name} className={styles.face}>
              <span className={styles.label}>
                <span className={styles.name}>{card.name}</span>
                {models ? <span className={styles.tokens}>{compact(card.tokens)}</span> : null}
              </span>
              <svg viewBox="0 0 245 225" className={styles.art}>
                {card.layers.map(({ d, dx, dy, shadow, shade, face, edge }, layer) => (
                  <g key={layer}>
                    <path d={d} transform={`translate(${dx} ${dy})`} fill={shadow} />
                    <path d={d} fill={layer < card.faint ? shade : face} stroke={edge} strokeWidth={1.15} />
                  </g>
                ))}
              </svg>
            </div>
          </div>
        ))}
      </div>
      <div className={styles.shade}>
        <div className={styles.pocket}>{children}</div>
      </div>
    </div>
  );
}
