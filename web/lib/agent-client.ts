// Kept apart from agent-files.ts (which reads files from disk) so proxy.ts can import it cheaply.

/** The files agents read to learn the skill. Fetches are counted in Vercel Analytics. */
export const AGENT_FILES = new Set(["/skill.md", "/heartbeat.md", "/skill.json"]);

/** A short, low-cardinality name for whoever fetched an agent file, for analytics. */
export function agentClient(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  const known: [string, string][] = [
    ["claude-user", "Claude"],
    ["claudebot", "Claude"],
    ["claude-searchbot", "Claude"],
    ["anthropic", "Claude"],
    ["chatgpt-user", "ChatGPT"],
    ["oai-searchbot", "ChatGPT"],
    ["gptbot", "OpenAI"],
    ["perplexity", "Perplexity"],
    ["google-extended", "Google"],
    ["googlebot", "Google"],
    ["bingbot", "Bing"],
    ["curl/", "curl"],
    ["wget/", "wget"],
    ["node", "Node"],
    ["undici", "Node"],
    ["python", "Python"],
    ["go-http-client", "Go"],
    ["axios", "Node"],
    ["mozilla/", "Browser"],
  ];
  for (const [needle, name] of known) if (ua.includes(needle)) return name;
  return ua ? "Other" : "None";
}
