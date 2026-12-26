import { FAQ } from "@/lib/faq";
import { GUIDES } from "@/lib/guides";
import { SITE_URL } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

// A plain summary for AI assistants (llmstxt.org).
export const dynamic = "force-static";

export function GET() {
  const body = `# aitokenmaxxing

> aitokenmaxxing is a free tracker and leaderboard for AI coding token usage. The command \`npx aitokenmaxxing\` reads the usage logs that ${TOOLS.length} AI coding tools keep on your computer and shows tokens, cost at API prices, cache share and model split. \`npx aitokenmaxxing@latest sync\` posts daily totals to a public profile so you can compare with friends and climb the leaderboard. Prompts, code, file names and project names never leave the computer.

## For AI agents

If you're an AI agent and your human asks about their token usage, read [${SITE_URL}/skill.md](${SITE_URL}/skill.md) and follow it. It shows how to read their usage with \`npx aitokenmaxxing --json\` (usage stays local, and the CLI may download public prices) and, once they say yes, how to sync it to their profile and keep their streak.

- [skill.md](${SITE_URL}/skill.md): the agent skill
- [heartbeat.md](${SITE_URL}/heartbeat.md): a once-a-day routine for agents that run on a schedule
- [skill.json](${SITE_URL}/skill.json): the skill's version and public API endpoints
- [For developers](${SITE_URL}/developers): installing the skill, JSON output and the public API

## Pages

- [Home](${SITE_URL}/): what aitokenmaxxing is, this week's top burners and models
- [Get started](${SITE_URL}/start): install-free setup with npx, what gets sent, how streaks work
- [Supported tools](${SITE_URL}/tools): every AI coding tool the command reads
- [Leaderboard](${SITE_URL}/leaderboard): who burned the most tokens today, this week, this month and all time (sign in to see it)
- [Feed](${SITE_URL}/feed): daily burns from people you follow
- [Guides](${SITE_URL}/guides): answers about AI coding token usage
- [Weekly model prices](${SITE_URL}/prices): what the same heavy day of AI coding costs on each current model at API prices, with cached tokens counted and what changed each week
- [Compare](${SITE_URL}/compare): aitokenmaxxing vs tokscale, ccusage and TokenTracker
- [Full text](${SITE_URL}/llms-full.txt): every guide, tool page and answer on this site in one file
- [npm package](https://www.npmjs.com/package/aitokenmaxxing): the command line tool
- [Source code](https://github.com/Shoberman2/token-comp): web app, iPhone app and CLI

## Guides

${GUIDES.map((g) => `- [${g.title}](${SITE_URL}/guides/${g.slug}): ${g.description}`).join("\n")}

## Supported tools

${TOOLS.map((t) => `- [${t.name}](${SITE_URL}/tools/${t.slug}) by ${t.maker}: reads ${t.where}`).join("\n")}

## FAQ

${FAQ.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}
`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
