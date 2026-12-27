// One heavy day of AI coding and what it costs at a model's API prices. Plain JavaScript, so the
// command's own tests can check that the website counts a day the way the command does
// (cli/test/price-board.test.mjs).

/** @typedef {{ input: number, cacheWrite: number, cacheRead: number, output: number }} PerKind */

/**
 * The day, in tokens. Our own example, with the mix the home page uses for a usual coding-agent day.
 * @type {PerKind}
 */
export const DAY = { input: 500_000, cacheWrite: 3_000_000, cacheRead: 96_000_000, output: 500_000 };

/**
 * A model's prices from its entry in LiteLLM's list, in dollars per token. Null when one is missing:
 * a model without a cache price is left out, never guessed. A 0 for these three is one nobody filled in.
 * @param {Record<string, unknown> | undefined} entry
 * @returns {PerKind | null}
 */
export function pricesOf(entry) {
  const price = (/** @type {string} */ field) => {
    const value = entry?.[field];
    return typeof value === "number" && value > 0 ? value : null;
  };
  const input = price("input_cost_per_token");
  const cacheRead = price("cache_read_input_token_cost");
  const output = price("output_cost_per_token");
  if (input === null || cacheRead === null || output === null) return null;
  // Saving to the cache goes as in the command: a listed 0 stays 0, and without a price it counts as input.
  const saved = entry?.cache_creation_input_token_cost;
  return { input, cacheWrite: typeof saved === "number" ? saved : input, cacheRead, output };
}

/**
 * @param {PerKind} prices
 * @returns {number} dollars
 */
export function dayCost(prices) {
  return DAY.input * prices.input + DAY.cacheWrite * prices.cacheWrite + DAY.cacheRead * prices.cacheRead + DAY.output * prices.output;
}
