import { palette, styleIndex } from "./wallet";

export const stock = (model: string) => palette[styleIndex(model)];

// One day, used by every picture on the home page so the numbers agree with each other.
export const day = [
  { name: "Grok 4.6", tokens: 6215894, rates: [2, 6, 0.5, 2] },
  { name: "Gemini 3.1 Pro", tokens: 13367172, rates: [2, 12, 0.2, 2] },
  { name: "GPT-6.2 Sol", tokens: 27805170, rates: [2, 10, 0.1, 2.5] },
  { name: "Claude Opus 5.5", tokens: 37214452, rates: [4, 20, 0.2, 5] },
] as const;

// API prices are LiteLLM's, in dollars per million tokens: input, output, cache read, cache write.
// The mix is a usual coding-agent day, where nearly everything is read back from cache.
const mix = [0.005, 0.005, 0.96, 0.03];
export const costs = day.map(({ name, tokens, rates }) => ({
  name,
  cost: Math.round(tokens * rates.reduce((sum, rate, i) => sum + rate * mix[i], 0) * 1e-4) / 100,
}));
export const totalCost = costs.reduce((sum, c) => sum + c.cost, 0);

export const friends = [
  {
    name: "Alex",
    models: [
      { name: "Gemini 3.1 Pro", tokens: 9120400 },
      { name: "Claude Opus 5.5", tokens: 18240900 },
      { name: "GPT-6.2 Sol", tokens: 33860200 },
    ],
  },
  { name: "You", models: day.map(({ name, tokens }) => ({ name, tokens })) },
  {
    name: "Sam",
    models: [
      { name: "Grok 4.6", tokens: 11480300 },
      { name: "Gemini 3.1 Pro", tokens: 27410600 },
    ],
  },
].map((f) => ({ ...f, total: f.models.reduce((sum, m) => sum + m.tokens, 0) }));
