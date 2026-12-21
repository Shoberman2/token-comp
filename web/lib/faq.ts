import { TOOLS } from "./tools";

const toolNames = TOOLS.map((t) => t.name);
const toolList = `${toolNames.slice(0, -1).join(", ")} and ${toolNames[toolNames.length - 1]}`;

// Shown on the home page and in its FAQPage structured data. Plain text answers so they read
// the same to people, search engines and AI assistants.
export const FAQ: { q: string; a: string }[] = [
  {
    q: "What is aitokenmaxxing?",
    a: `aitokenmaxxing is a free tracker and leaderboard for AI coding tokens. It reads the usage logs on your computer to show your tokens by model in a daily wallet. Share it as an image or compare your totals with friends and the wider community.`,
  },
  {
    q: "Can I get a reminder to post?",
    a: "Yes. On a Mac with version 0.3.0 or later, run npx aitokenmaxxing posting remind for a 9 PM reminder. You can review the totals and post once or skip. If you ignore the reminder, nothing gets posted.",
  },
  {
    q: "How do I track my Claude Code token usage?",
    a: "Run npx aitokenmaxxing in a terminal to see your tokens, cost at API prices, cache share and busiest day, without posting anything. Run npx aitokenmaxxing sync to post your last 7 days to your profile. It reads the logs Claude Code keeps in ~/.claude/projects.",
  },
  {
    q: "Which AI coding tools does it support?",
    a: `${TOOLS.length} tools: ${toolList}. Tools you don't use are skipped. Cursor isn't counted yet because it keeps accurate usage only on its servers.`,
  },
  {
    q: "What leaves my computer when I sync?",
    a: "For each day: total tokens per tool, the top models with their tokens and estimated cost, the cache share, the number of sessions and the time of the last activity. Never prompts, code, file names or project names.",
  },
  {
    q: "How is the cost worked out?",
    a: "From LiteLLM's public price list for each model, or the tool's own figure when it records one. It's what the same usage would cost on the API, not what your subscription charges.",
  },
  {
    q: "Why do most of my tokens come from cache?",
    a: "Coding agents send the whole conversation again on every turn. Providers serve the repeated part from cache at a fraction of the price, so it's normal for 90% or more of a coding agent's tokens to be cache reads.",
  },
  {
    q: "Is aitokenmaxxing free?",
    a: "Yes. The command, your profile, following friends and the leaderboard are all free.",
  },
];

export function faqJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}
