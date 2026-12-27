import Link from "next/link";
import { CopyCommand } from "@/components/CopyCommand";
import { JsonLd } from "@/components/JsonLd";
import { compact } from "@/lib/format";
import { dollars, listPage, weekDates, weeksBefore, type Board } from "@/lib/price-board";
import { DAY } from "@/lib/price-day.mjs";
import { ORG_ID, WEBSITE_ID, breadcrumbJsonLd } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import styles from "./price-board.module.css";

const PARTS = [
  ["cacheRead", "Read from cache"],
  ["cacheWrite", "Saved to cache"],
  ["input", "New input"],
  ["output", "Output"],
] as const;
const TOKENS = PARTS.reduce((sum, [part]) => sum + DAY[part], 0);

const h1 = "text-balance font-display text-[40px] font-bold leading-[1.02] tracking-[-0.035em] md:text-[56px]";
const h2 = "font-display text-2xl font-bold tracking-tight";
const body = "text-[16px] leading-relaxed text-fog";
const link = "text-bone underline underline-offset-4";

/** "Week 52 Of 2026" */
export function weekTitle(week: string): string {
  return `Week ${Number(week.slice(6))} Of ${week.slice(0, 4)}`;
}

function Bars({ rows }: { rows: { name: string; value: string; share: number }[] }) {
  return (
    <ul className="flex flex-col gap-5 rounded-[28px] bg-panel-2 p-6 sm:p-10">
      {rows.map((row) => (
        <li key={row.name} className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-[16px] font-semibold text-bone">{row.name}</span>{" "}
            <span className="shrink-0 font-display text-[17px] font-bold tabular">{row.value}</span>
          </div>
          <div className="h-2 rounded-full bg-ink" aria-hidden>
            <div className={`h-2 rounded-full bg-bone ${styles.bar}`} style={{ width: `${row.share * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** One week of the price board: the week we are in, or a finished one with an address of its own. */
export function PriceBoard({ board, finished = false }: { board: Board | null; finished?: boolean }) {
  const own = finished && board;
  const title = own ? `AI Coding Costs, ${weekTitle(board.week)}` : "What A Day Of AI Coding Costs";
  const path = own ? `/prices/${board.week}` : "/prices";
  const earlier = board && !finished ? weeksBefore(board.week).reverse() : [];

  return (
    <article className="reading flex flex-col gap-14">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Article",
            headline: title,
            url: `${SITE_URL}${path}`,
            mainEntityOfPage: `${SITE_URL}${path}`,
            ...(board ? { dateModified: board.at } : {}),
            ...(own ? { datePublished: board.at } : {}),
            inLanguage: "en-US",
            image: `${SITE_URL}/og.png`,
            author: { "@id": ORG_ID },
            publisher: { "@id": ORG_ID },
            isPartOf: { "@id": WEBSITE_ID },
            isBasedOn: listPage(),
          },
          breadcrumbJsonLd([{ name: "Weekly model prices", path: "/prices" }, ...(own ? [{ name: weekTitle(board.week), path }] : [])]),
        ]}
      />

      <header className="rise flex flex-col gap-5 pt-4">
        {own ? (
          <nav aria-label="Breadcrumb" className="text-[16px] text-fog">
            <Link href="/prices" className="inline-flex min-h-11 items-center hover:text-bone">
              This week&apos;s prices
            </Link>
          </nav>
        ) : null}
        <h1 className={h1}>{title}</h1>
        {board ? (
          <>
            <p className="text-[19px] leading-relaxed text-bone">
              {/* One string: next to an &apos; the compiler drops the space after a value. */}
              {`The same heavy day on ${board.models.length} models, at API prices. It isn't what a monthly plan costs.`}
            </p>
            <p className="text-[16px] text-dim">
              {own
                ? `${weekDates(board.week)}, at the prices the week closed with.`
                : `Week ${Number(board.week.slice(6))}, ${weekDates(board.week)}. Prices read ${new Date(board.at).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}.`}
            </p>
          </>
        ) : (
          <p className="text-[19px] leading-relaxed text-bone">The price list can&apos;t be read right now. Please come back in a few minutes.</p>
        )}
      </header>

      {board ? (
        <>
          <section aria-label="What the day costs on each model">
            <Bars rows={board.models.map((m) => ({ name: m.name, value: dollars(m.cost), share: m.cost / board.models[board.models.length - 1].cost }))} />
          </section>

          <section className="flex flex-col gap-4">
            <h2 className={h2}>{own ? "What Changed That Week" : "What Changed This Week"}</h2>
            {board.changes.length ? (
              <ul className="flex flex-col gap-2">
                {board.changes.map((change) => (
                  <li key={change} className={body}>
                    {change}
                  </li>
                ))}
              </ul>
            ) : (
              <p className={body}>Same models, same costs as at the end of the week before.</p>
            )}
          </section>

          <section className="flex flex-col gap-4">
            <h2 className={h2}>The Day We Price</h2>
            <p className={body}>
              {compact(TOKENS)} tokens: our example of a heavy day, not an average. A coding agent sends the whole conversation again on every turn, so{" "}
              <Link href="/guides/cache-read-tokens" className={link}>
                nearly all of it comes from cache
              </Link>
              .
            </p>
            <Bars rows={PARTS.map(([part, name]) => ({ name, value: `${(DAY[part] / TOKENS) * 100}%`, share: DAY[part] / TOKENS }))} />
          </section>

          <section className="flex flex-col gap-4">
            <h2 className={h2}>The Prices Behind It</h2>
            <p className={body}>
              Dollars per million tokens, from{" "}
              <a href={listPage(own ? board.week : undefined)} target="_blank" rel="noopener noreferrer" className={link}>
                LiteLLM&apos;s public price list
              </a>
              . Each part of the day is multiplied by its price. Where no price for saving to cache is listed, those tokens count as new input. A listed $0 counts as $0. A model without a price for reading from cache is left out. Batch and off-peak discounts aren&apos;t counted, and neither are the higher rates some models charge for long prompts, from 100,000 tokens up.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[16px] text-fog tabular">
                <thead>
                  <tr>
                    <th scope="col" className="py-2 pr-2 text-left align-bottom font-semibold text-bone">
                      Model
                    </th>
                    {PARTS.map(([part, name]) => (
                      <th key={part} scope="col" className="py-2 pl-2 text-right align-bottom font-semibold text-bone">
                        {name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {board.models.map((m) => (
                    <tr key={m.name}>
                      <th scope="row" className="py-2 pr-2 text-left font-normal text-bone">
                        {m.name}
                      </th>
                      {PARTS.map(([part]) => (
                        <td key={part} className="py-2 pl-2 text-right align-top">
                          {dollars(m.prices[part] * 1e6, 4)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}

      {earlier.length ? (
        <section className="flex flex-col gap-3">
          <h2 className={h2}>Earlier Weeks</h2>
          <ul className="flex flex-col gap-1">
            {earlier.map((week) => (
              <li key={week}>
                <Link href={`/prices/${week}`} className="inline-flex min-h-11 items-center text-[16px] text-fog underline underline-offset-4 hover:text-bone">
                  {weekDates(week)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col items-center gap-5 rounded-[24px] bg-panel-2 px-6 py-12 text-center">
        <h2 className="text-balance font-display text-[28px] font-bold leading-tight tracking-tight md:text-[36px]">What Did Your Day Cost?</h2>
        <p className="max-w-md text-balance text-[16px] leading-relaxed text-fog">
          One command reads the logs your coding tools keep and shows your tokens. It estimates their cost with its own prices, which can differ from the ones here. Nothing is posted.
        </p>
        <CopyCommand command="npx aitokenmaxxing@latest" onPanel />
        <Link href="/login" className="btn btn-primary btn-lg">
          Start burning
        </Link>
      </section>
    </article>
  );
}
