// Tracked on every post, but never used for ranking.
export const BASE_MODELS = [
  "Claude Fable 5.2",
  "Claude Opus 5.5",
  "Claude Sonnet 5.5",
  "Claude Haiku 5.5",
  "Claude Code",
  "GPT-6.2 Sol",
  "GPT-6.2 Astra",
  "GPT-6.1 Terra",
  "GPT-6 Luna",
  "Codex",
  "Gemini 4 Neon",
  "Gemini 4 Carbon",
  "Gemini 4 Hydrogen",
  "Gemini 3.8 Flash",
  "Grok 4.7",
  "Grok Build",
  "Cursor",
  "DeepSeek V4.1",
  "Kimi K3.1 Pro",
  "Qwen 4 Max",
  "Mistral Large 4",
  "Muse Spark",
  // Earlier models, still pickable for older posts and slower upgraders.
  "Claude Opus 4.8",
  "Claude Sonnet 5",
  "Claude Haiku 4.5",
  "GPT-5",
  "GPT-5 mini",
  "GPT-5 nano",
  "GPT-4.1",
  "GPT-4.1 mini",
  "GPT-4o",
  "o3",
  "o4-mini",
  "Gemini 3 Pro",
  "Gemini 3 Flash",
  "Gemini 2.5 Pro",
  "Gemini 2.5 Flash",
  "Grok 4",
  "Grok 3",
  "Llama 4",
  "Llama 3.3",
  "DeepSeek V3",
  "DeepSeek R1",
  "Mistral Large",
  "Codestral",
  "Command R+",
  "Perplexity Sonar",
  "Qwen 3",
  "Kimi K2",
  "Other",
];

export const MODELS = BASE_MODELS;

export function normalizeModelName(model: string | null | undefined) {
  const clean = (model || "").trim().replace(/\s+/g, " ").slice(0, 120);
  return clean || "Other";
}

export function mergeModels(dynamicModels: string[]) {
  const seen = new Set<string>();
  const merged: string[] = [];

  for (const model of [...BASE_MODELS, ...dynamicModels.map(normalizeModelName)]) {
    const key = model.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(model);
  }

  return merged;
}
