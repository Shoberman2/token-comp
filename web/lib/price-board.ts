import { unstable_cache } from "next/cache";
import { dayCost, pricesOf, type PerKind } from "./price-day.mjs";

// The weekly price board at /prices: what the same heavy day of AI coding costs on each current model.
//
// Nothing is stored. The prices are LiteLLM's public list, the one the command uses, and GitHub keeps
// every version of it. So a finished week is read from the list as it stood when the week closed, and
// its page appears by itself. Weeks run from Monday to Sunday, UTC.

/** The first week with a page of its own. */
const FIRST_WEEK = "2026-w52";

// The model families on the board: the entry of the model's own maker in the list, and the name people
// know. # is the version, as 5-6 or 6.3. The newest one with a full price is shown, so a new version needs
// no change here. (One digit after the dot: xAI's grok-4.20 is older than its grok-4.3.)
const FAMILIES = [
  ["claude-fable-#", "Claude Fable #"],
  ["claude-opus-#", "Claude Opus #"],
  ["claude-sonnet-#", "Claude Sonnet #"],
  ["claude-haiku-#", "Claude Haiku #"],
  ["gpt-#-astra", "GPT-# Astra"],
  ["gpt-#-sol", "GPT-# Sol"],
  ["gpt-#-terra", "GPT-# Terra"],
  ["gpt-#-luna", "GPT-# Luna"],
  ["gemini/gemini-#-carbon", "Gemini # Carbon"],
  ["gemini/gemini-#-neon", "Gemini # Neon"],
  ["gemini/gemini-#-flash", "Gemini # Flash"],
  ["xai/grok-#", "Grok #"],
  ["moonshot/kimi-k#-pro", "Kimi K# Pro"],
  ["deepseek/deepseek-flash", "DeepSeek Flash"], // DeepSeek's own name for its newest Flash
] as const;

export type Model = { family: string; name: string; cost: number; prices: PerKind };
export type Board = {
  week: string;
  /** When the prices were read or, for a finished week, the Monday its page appears. */
  at: string;
  models: Model[];
  /** What is different from the end of the week before, one sentence each. */
  changes: string[];
};

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

/** The address of the week a moment is in, as "2026-w53". It belongs to the year its Thursday is in (ISO 8601). */
export function weekOf(moment: Date): string {
  const monday = Math.floor(moment.getTime() / DAY_MS) - ((moment.getUTCDay() + 6) % 7);
  const thursday = new Date((monday + 3) * DAY_MS);
  const year = thursday.getUTCFullYear();
  const number = 1 + Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / WEEK_MS);
  return `${year}-w${String(number).padStart(2, "0")}`;
}

/** The Monday a week starts on. */
export function weekStart(week: string): Date {
  const [year, number] = week.split("-w").map(Number);
  const fourth = new Date(Date.UTC(year, 0, 4)); // always in week 1
  return new Date(fourth.getTime() - ((fourth.getUTCDay() + 6) % 7) * DAY_MS + (number - 1) * WEEK_MS);
}

/** The Monday after, when the week is over and its page appears. */
export function weekEnd(week: string): Date {
  return new Date(weekStart(week).getTime() + WEEK_MS);
}

/** The last second before a Monday. A price that starts on the Monday itself belongs to the new week. */
function lastSecondBefore(monday: Date): string {
  return new Date(monday.getTime() - 1000).toISOString();
}

/** Every week with a page of its own before this one, oldest first. */
export function weeksBefore(week: string): string[] {
  const weeks: string[] = [];
  for (let w = FIRST_WEEK; w < week; w = weekOf(weekEnd(w))) weeks.push(w);
  return weeks;
}

export function isFinished(week: string): boolean {
  return weeksBefore(weekOf(new Date())).includes(week);
}

/** "December 21 to 27, 2026" */
export function weekDates(week: string): string {
  const dates = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
  return dates.formatRange(weekStart(week), new Date(weekEnd(week).getTime() - DAY_MS)).replace(/\s*–\s*/, " to ");
}

export function dollars(amount: number, most = 2): string {
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: most });
}

const REPO = "BerriAI/litellm";
const FILE = "model_prices_and_context_window.json";

/** The price list for people to look at, as it is now or as a week closed with it. */
export function listPage(week?: string): string {
  return `https://github.com/${REPO}/blob/main${week ? encodeURIComponent(`@{${lastSecondBefore(weekEnd(week))}}`) : ""}/${FILE}`;
}

async function read(url: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
}

async function readList(moment?: string): Promise<Record<string, Record<string, unknown>>> {
  if (!moment) return read(`https://raw.githubusercontent.com/${REPO}/main/${FILE}`);
  return read(`https://github.com/${REPO}/raw/main@{${moment}}/${FILE}`).catch(async () => {
    // The list of commits knows it too, but answers only 60 questions an hour.
    const [commit] = await read(`https://api.github.com/repos/${REPO}/commits?path=${FILE}&until=${moment}&per_page=1`);
    return read(`https://raw.githubusercontent.com/${REPO}/${commit.sha}/${FILE}`);
  });
}

/** The newest version of each family that has a full price and is not retired. */
async function modelsAt(moment?: string): Promise<Model[]> {
  const list = await readList(moment);
  const today = moment ?? new Date().toISOString();
  const models = FAMILIES.flatMap(([family, name]): Model[] => {
    const pattern = new RegExp(`^${family.replace("#", "(\\d+)(?:[.-](\\d))?")}$`);
    const newest = Object.keys(list)
      .map((id) => id.match(pattern))
      .filter((id) => id !== null)
      .sort((a, b) => Number(b[1]) - Number(a[1]) || Number(b[2] ?? 0) - Number(a[2] ?? 0));
    for (const [id, major, minor] of newest) {
      const prices = pricesOf(list[id]);
      if (!prices || String(list[id].deprecation_date ?? "9999") <= today) continue;
      return [{ family, name: name.replace("#", [major, minor].filter(Boolean).join(".")), cost: Math.round(dayCost(prices) * 100) / 100, prices }];
    }
    return [];
  });
  // A damaged list is not news about prices. Failing here keeps the last good week.
  if (models.length < FAMILIES.length / 2) throw new Error("The price list is missing most models");
  return models;
}

function whatChanged(before: Model[], now: Model[]): string[] {
  return FAMILIES.flatMap(([family]) => {
    const old = before.find((m) => m.family === family);
    const current = now.find((m) => m.family === family);
    if (!current) return old ? [`${old.name} left the board. The list has it as retired or without a full price.`] : [];
    if (!old) return [`${current.name} joined the board at ${dollars(current.cost)}.`];
    const move = old.cost === current.cost ? "" : `went from ${dollars(old.cost)} to ${dollars(current.cost)}`;
    if (old.name !== current.name) return [`${current.name} replaced ${old.name}${move ? `, and the day ${move}` : " at the same cost"}.`];
    return move ? [`${current.name} ${move}.`] : [];
  });
}

async function build(week: string, finished = false): Promise<Board> {
  const [before, models] = await Promise.all([modelsAt(lastSecondBefore(weekStart(week))), modelsAt(finished ? lastSecondBefore(weekEnd(week)) : undefined)]);
  return { week, at: (finished ? weekEnd(week) : new Date()).toISOString(), models: models.sort((a, b) => a.cost - b.cost), changes: whatChanged(before, models) };
}

// Next.js keeps both between visits, and keeps what it has when GitHub can't be read: the last good week,
// whole and with its date. That can outlive a release, so raise the number when the same list should give
// another board.
const KEPT_AS = ["price-board-v1", ...FAMILIES.flat()];

/** The week we are in, at prices read within the last hour or so. */
export const newestBoard = unstable_cache(() => build(weekOf(new Date())), [...KEPT_AS, "newest"], { revalidate: 3600 });

/** A finished week, at the prices it closed with. */
export const weekBoard = unstable_cache((week: string) => build(week, true), [...KEPT_AS, "finished"], { revalidate: false });
