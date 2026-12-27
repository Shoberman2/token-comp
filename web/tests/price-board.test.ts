import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as llms } from "@/app/llms.txt/route";
import PricesPage from "@/app/prices/page";
import WeekPage from "@/app/prices/[week]/page";
import sitemap from "@/app/sitemap";
import { newestBoard, weekBoard, weekDates, weekEnd, weekOf, weekStart } from "@/lib/price-board";
import { dayCost, pricesOf } from "@/lib/price-day.mjs";

// The clock and GitHub are stand-ins, so a test can walk through a few Mondays. Nothing goes online.

// Next's cache as the board leans on it: what can't be refreshed stays as it was.
const cache = vi.hoisted(() => new Map<string, { value: unknown; at: number }>());
vi.mock("next/cache", () => ({
  unstable_cache:
    (load: (...args: unknown[]) => Promise<unknown>, keys: string[], { revalidate }: { revalidate: number | false }) =>
    async (...args: unknown[]) => {
      const key = JSON.stringify([keys, args]);
      const kept = cache.get(key);
      if (kept && (revalidate === false || Date.now() - kept.at < revalidate * 1000)) return kept.value;
      try {
        const value = await load(...args);
        cache.set(key, { value, at: Date.now() });
        return value;
      } catch (error) {
        if (kept) return kept.value;
        throw error;
      }
    },
}));

type List = Record<string, Record<string, unknown>>;

/** An entry as LiteLLM writes it, from dollars per million tokens. */
const entry = (input: number, saved: number | null, cached: number | null, output: number, more = {}) => ({
  input_cost_per_token: input / 1e6,
  ...(saved === null ? {} : { cache_creation_input_token_cost: saved / 1e6 }),
  ...(cached === null ? {} : { cache_read_input_token_cost: cached / 1e6 }),
  output_cost_per_token: output / 1e6,
  ...more,
});

// The list on December 21, 2026, down to what matters here.
const december21: List = {
  sample_spec: { input_cost_per_token: "a number" },
  "claude-fable-5-2": entry(8, 10, 0.2, 40),
  "claude-opus-4-20250514": entry(15, 18.75, 1.5, 75),
  "claude-opus-5": entry(5, 6.25, 0.5, 25),
  "claude-opus-5-5": entry(4, 5, 0.2, 20),
  "claude-sonnet-5-5": entry(2, 2.5, 0.1, 10),
  "claude-haiku-5-5": entry(0.1, 0.125, 0.01, 0.5),
  "gpt-6.2-astra": entry(8, 10, 0.4, 40),
  "gpt-6.3-astra": entry(8, 10, 0.4, 40),
  "gpt-6.3-astra-law": entry(80, 100, 4, 400),
  "gpt-6.2-sol": entry(2, 2.5, 0.1, 10),
  "gpt-6.1-terra": entry(1, 1.25, 0.05, 5),
  "gpt-6-luna": entry(0.1, 0.125, 0.01, 0.5),
  "openrouter/google/gemini-9-carbon": entry(1, null, 0.1, 1),
  "gemini/gemini-4-carbon": entry(4, null, 0.2, 20),
  "gemini/gemini-4-neon": entry(3, null, 0.15, 15),
  "gemini/gemini-3.8-flash": entry(0.75, null, 0.075, 3.75),
  "xai/grok-4.7": entry(2, null, 0.5, 6),
  "xai/grok-4.20": entry(1.25, null, 0.2, 2.5), // older than 4.3
  "moonshot/kimi-k3.1-pro": entry(2, 2, 0.2, 10),
  "deepseek/deepseek-flash": entry(0.3, 0, 0.006, 1.2),
};
const december22: List = { ...december21, "claude-opus-5-6": entry(4, 5, 0.2, 20), "claude-sonnet-5-6": entry(2, 2.5, 0.1, 10) };
const january1: List = { ...december22, "gemini/gemini-3.8-flash": entry(1.5, null, 0.15, 7.5) };

let history: [string, List | "broken"][];
let github: { down: boolean; dates: boolean };
let asked: string[];

vi.stubGlobal("fetch", async (input: string | URL | Request) => {
  const url = decodeURIComponent(input instanceof Request ? input.url : String(input));
  if (!url.includes("BerriAI/litellm")) throw new Error("There is no database here");
  asked.push(url);
  if (github.down) throw new Error("GitHub is down");
  const asOf = (moment: string) => {
    const list = history.filter(([from]) => Date.parse(from) <= Date.parse(moment)).at(-1)![1];
    return new Response(list === "broken" ? '{ "claude-opus-5-6": {{' : JSON.stringify(list));
  };
  const dated = url.match(/raw\/main@\{(.+)\}/)?.[1];
  if (dated) return github.dates ? asOf(dated) : new Response("", { status: 429 });
  const until = url.match(/api\.github\.com.*until=([^&]+)/)?.[1];
  if (until) return Response.json([{ sha: until.replace(/\D/g, "") }]);
  const commit = url.match(/litellm\/(\d{8})(\d{2})(\d{2})/);
  if (commit) return asOf(`${commit[1].slice(0, 4)}-${commit[1].slice(4, 6)}-${commit[1].slice(6)}T${commit[2]}:${commit[3]}:00Z`);
  return asOf(new Date().toISOString());
});

const clock = (moment: string) => vi.setSystemTime(new Date(moment));
const week = (address: string) => WeekPage({ params: Promise.resolve({ week: address }) });
const text = async (page: Promise<React.ReactElement>) => renderToStaticMarkup(await page).replace(/<script.*?<\/script>|<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const cost = (board: { models: { name: string; cost: number }[] }, name: string) => board.models.find((m) => m.name === name)?.cost;
const listed = async () => (await sitemap()).filter((page) => page.url.includes("/prices")).map((page) => [new URL(page.url).pathname, page.lastModified]);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  clock("2026-12-26T12:00:00Z");
  cache.clear();
  asked = [];
  github = { down: false, dates: true };
  history = [["2026-01-01", december21], ["2026-12-22T17:00:00Z", december22], ["2027-01-01T08:00:00Z", january1]];
});
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("what the day costs", () => {
  it("is each part of the day times the model's own price for it", () => {
    // Half a million new, 3 million saved, 96 million from cache, half a million written.
    expect(dayCost(pricesOf(entry(4, 5, 0.2, 20))!)).toBeCloseTo(2 + 15 + 19.2 + 10, 9);
  });

  it("bills what is saved as input when no price for saving is listed, and keeps a listed 0", () => {
    expect(pricesOf(entry(3, null, 0.15, 15))!.cacheWrite).toBe(3 / 1e6);
    expect(dayCost(pricesOf(entry(0.3, 0, 0.006, 1.2))!)).toBeCloseTo(0.15 + 0.576 + 0.6, 9);
  });

  it("is never guessed when a price is missing", () => {
    expect(pricesOf(entry(4, 5, null, 20))).toBeNull();
    expect(pricesOf(entry(0, 0, 0, 0))).toBeNull(); // how a model is listed before it has prices
    expect(pricesOf(undefined)).toBeNull();
  });
});

describe("the models on the board", () => {
  it("are the newest version of each family, from its own maker, cheapest first", async () => {
    const { models } = await newestBoard();
    expect(models.map((m) => `${m.name} ${m.cost}`)).toEqual([
      "DeepSeek Flash 1.33",
      "Claude Haiku 5.5 1.64",
      "GPT-6 Luna 1.64",
      "GPT-6.1 Terra 11.55",
      "Gemini 3.8 Flash 11.7",
      "Claude Sonnet 5.6 23.1",
      "GPT-6.2 Sol 23.1",
      "Kimi K3.1 Pro 31.2",
      "Gemini 4 Neon 32.4",
      "Gemini 4 Carbon 43.2",
      "Claude Opus 5.6 46.2",
      "Grok 4.7 58",
      "Claude Fable 5.2 73.2",
      "GPT-6.3 Astra 92.4",
    ]);
  });

  it("leave out a version without a cache price, or one that is retired", async () => {
    history = [["2026-01-01", { ...december21, "claude-opus-5-6": entry(4, 5, null, 20), "gpt-6.4-astra": entry(1, 1, 0.1, 1, { deprecation_date: "2026-12-01" }), "moonshot/kimi-k3.1-pro": entry(2, 2, null, 10) }]];
    const board = await newestBoard();
    expect(cost(board, "Claude Opus 5.6")).toBeUndefined();
    expect(cost(board, "Claude Opus 5.5")).toBe(46.2);
    expect(cost(board, "GPT-6.3 Astra")).toBe(92.4);
    expect(board.models).toHaveLength(13); // no Kimi
  });
});

describe("weeks", () => {
  it("run from Monday to Sunday and belong to the year most of their days are in", () => {
    expect(["2026-12-27T23:59:59Z", "2026-12-28T00:00:00Z", "2027-01-03T23:59:59Z", "2027-01-04T00:00:00Z", "2024-12-30T00:00:00Z"].map((day) => weekOf(new Date(day)))).toEqual([
      "2026-w52", "2026-w53", "2026-w53", "2027-w01", "2025-w01",
    ]);
    for (const address of ["2026-w01", "2026-w53", "2027-w01", "2028-w52"]) {
      expect(weekOf(weekStart(address))).toBe(address);
      expect(weekOf(new Date(weekEnd(address).getTime() - 1))).toBe(address);
    }
    expect(weekDates("2026-w52")).toBe("December 21 to 27, 2026");
    expect(weekDates("2026-w53")).toBe("December 28, 2026 to January 3, 2027");
  });

  it("get a page of their own when they are over, by themselves, Monday after Monday", async () => {
    clock("2026-12-27T23:59:00Z");
    await expect(week("2026-w52")).rejects.toThrow("404");
    expect(await listed()).toEqual([["/prices", undefined]]); // its prices can change any day
    expect(await text(PricesPage())).not.toContain("Earlier Weeks");

    clock("2026-12-28T01:00:00Z");
    expect(await text(week("2026-w52"))).toContain("AI Coding Costs, Week 52 Of 2026");
    await expect(week("2026-w53")).rejects.toThrow("404");
    expect(await listed()).toEqual([["/prices", undefined], ["/prices/2026-w52", new Date("2026-12-28T00:00:00Z")]]);
    expect(renderToStaticMarkup(await PricesPage())).toContain('href="/prices/2026-w52"');

    clock("2027-01-04T01:00:00Z");
    expect(await text(week("2026-w53"))).toContain("Gemini 3.8 Flash went from $11.70 to $23.40.");
    expect((await listed()).slice(1)).toEqual([
      ["/prices/2026-w52", new Date("2026-12-28T00:00:00Z")],
      ["/prices/2026-w53", new Date("2027-01-04T00:00:00Z")],
    ]);
  });

  it("keep the prices they closed with", async () => {
    clock("2027-02-01T00:00:00Z");
    expect(cost(await weekBoard("2026-w52"), "Gemini 3.8 Flash")).toBe(11.7);
    expect(cost(await weekBoard("2026-w53"), "Gemini 3.8 Flash")).toBe(23.4);
    expect(cost(await newestBoard(), "Gemini 3.8 Flash")).toBe(23.4);
  });

  it("leave a price that starts on a Monday to the week it starts in", async () => {
    history[2][0] = "2026-12-28T00:00:00Z";
    clock("2027-01-04T01:00:00Z");
    const closed = await weekBoard("2026-w52");
    expect(cost(closed, "Gemini 3.8 Flash")).toBe(11.7);
    expect(closed.at).toBe("2026-12-28T00:00:00.000Z"); // the Monday its page came out
    expect((await weekBoard("2026-w53")).changes).toEqual(["Gemini 3.8 Flash went from $11.70 to $23.40."]);
    expect(renderToStaticMarkup(await week("2026-w52"))).toContain(encodeURIComponent("@{2026-12-27T23:59:59.000Z}"));
  });

  it("answer only to an address that exists", async () => {
    clock("2027-02-01T00:00:00Z");
    for (const address of ["2026-w51", "2026-w54", "2026-W52", "2026-52", "2027-w1", "latest", "2099-w01"]) {
      await expect(week(address), address).rejects.toThrow("404");
    }
  });
});

describe("what changed", () => {
  it("names a new version, a new price and a model that came or went", async () => {
    expect((await newestBoard()).changes).toEqual(["Claude Opus 5.6 replaced Claude Opus 5.5 at the same cost.", "Claude Sonnet 5.6 replaced Claude Sonnet 5.5 at the same cost."]);
    cache.clear();
    const { "moonshot/kimi-k3.1-pro": kimi, ...withoutKimi } = december21;
    history = [["2026-01-01", withoutKimi], ["2026-12-22", { ...december21, "claude-fable-6": entry(10, 12.5, 0.2, 50), "gpt-6-luna": entry(0.2, 0.25, 0.02, 1), "deepseek/deepseek-flash": entry(0.3, 0, null, 1.2), "moonshot/kimi-k3.1-pro": kimi }]];
    expect((await newestBoard()).changes).toEqual([
      "Claude Fable 6 replaced Claude Fable 5.2, and the day went from $73.20 to $86.70.",
      "GPT-6 Luna went from $1.64 to $3.27.",
      "Kimi K3.1 Pro joined the board at $31.20.",
      "DeepSeek Flash left the board. The list has it as retired or without a full price.",
    ]);
  });

  it("says so when nothing did", async () => {
    clock("2026-12-28T01:00:00Z");
    expect(await text(PricesPage())).toContain("Same models, same costs as at the end of the week before.");
    clock("2027-01-11T01:00:00Z");
    expect(await text(week("2027-w01"))).toContain("Same models, same costs as at the end of the week before.");
  });
});

describe("when the price list can't be read", () => {
  it("keeps the last good week, also when a new week starts", async () => {
    const good = await newestBoard();
    clock("2026-12-28T03:00:00Z");
    github.down = true;
    expect(await newestBoard()).toEqual(good);
    expect(await text(PricesPage())).toContain("Week 52, December 21 to 27, 2026. Prices read December 26.");
    expect(await listed()).toEqual([["/prices", undefined]]); // no address nobody can open yet

    github.down = false;
    expect((await newestBoard()).week).toBe("2026-w53");
  });

  it("takes a broken or half empty list for no list", async () => {
    const good = await newestBoard();
    for (const list of ["broken", { "claude-opus-5-6": entry(4, 5, 0.2, 20) }] as const) {
      history.push(["2026-12-26T13:00:00Z", list]);
      clock("2026-12-26T15:00:00Z");
      expect(await newestBoard()).toEqual(good);
    }
  });

  it("asks GitHub a second way for the list of a finished week", async () => {
    clock("2026-12-28T01:00:00Z");
    github.dates = false;
    expect(cost(await weekBoard("2026-w52"), "Claude Opus 5.6")).toBe(46.2);
    expect(asked.some((url) => url.includes("until=2026-12-27T23:59:59.000Z"))).toBe(true);
  });

  it("fails on a site that is up, which keeps its last good page, but never stops a build", async () => {
    github.down = true;
    await expect(PricesPage()).rejects.toThrow("GitHub is down");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    expect(await text(PricesPage())).toContain("The price list can't be read right now.");
    expect(await listed()).toEqual([["/prices", undefined]]);
    vi.unstubAllEnvs();
  });
});

describe("the page", () => {
  it("shows the day it prices and says that these are API prices", async () => {
    const page = await text(PricesPage());
    expect(page).toContain("The same heavy day on 14 models, at API prices. It isn't what a monthly plan costs.");
    for (const part of ["Read from cache 96%", "Saved to cache 3%", "New input 0.5%", "Output 0.5%"]) expect(page).toContain(part);
  });

  it("doesn't promise that the command uses the prices shown", async () => {
    clock("2026-12-28T01:00:00Z");
    for (const page of [await text(PricesPage()), await text(week("2026-w52"))]) {
      expect(page).not.toContain("at these prices");
      expect(page).toContain("estimates their cost with its own prices, which can differ from the ones here.");
    }
  });

  it("is listed for AI assistants", async () => {
    expect(await llms().text()).toContain("https://www.aitokenmaxxing.co/prices)");
  });
});
