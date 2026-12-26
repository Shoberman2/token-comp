import assert from "node:assert/strict";
import test from "node:test";
import { DAY, dayCost, pricesOf } from "../../web/lib/price-day.mjs";
import { makePricer, slimPrices } from "../bin/aitokenmaxxing.mjs";

// aitokenmaxxing.co/prices shows what one heavy day costs on each model. A change to the formula in
// one place has to reach the other.
test("the website's weekly price board counts a day like this command", () => {
  const list = {
    "claude-opus-5-6": { input_cost_per_token: 4e-6, cache_creation_input_token_cost: 5e-6, cache_read_input_token_cost: 2e-7, output_cost_per_token: 2e-5 },
    "gpt-6.3-astra": { input_cost_per_token: 8e-6, cache_creation_input_token_cost: 1e-5, cache_read_input_token_cost: 4e-7, output_cost_per_token: 4e-5 },
    // No price of its own for saving to the cache: both bill that part as input.
    "gemini/gemini-4-neon": { input_cost_per_token: 3e-6, cache_read_input_token_cost: 1.5e-7, output_cost_per_token: 1.5e-5 },
    "deepseek/deepseek-flash": { input_cost_per_token: 3e-7, cache_creation_input_token_cost: 0, cache_read_input_token_cost: 6e-9, output_cost_per_token: 1.2e-6 },
  };
  // DeepSeek knows only cache hits and misses, so the logs of the same day have what was saved under input.
  const days = { "deepseek/deepseek-flash": { ...DAY, input: DAY.input + DAY.cacheWrite, cacheWrite: 0 } };
  const command = makePricer(slimPrices(list));
  for (const [model, entry] of Object.entries(list)) {
    const website = dayCost(pricesOf(entry));
    assert.ok(website > 1, model);
    assert.ok(Math.abs(website - command({ model, ...DAY, ...days[model], cacheWrite1h: 0 })) < 1e-9, model);
  }
});
