import { FAQ } from "@/lib/faq";
import { GUIDES, markdownText } from "@/lib/guides";
import { COMPANY, SITE_URL, SUPPORT_EMAIL } from "@/lib/site";
import { TOOL_DETAILS } from "@/lib/tool-details";
import { TOOLS } from "@/lib/tools";

// Everything an AI assistant needs to answer questions about aitokenmaxxing, in one file
// (the llms-full.txt companion to llms.txt). Built from the same data as the pages.
export const dynamic = "force-static";

const md = (text: string) => markdownText(text, SITE_URL);

export function GET() {
  const guides = GUIDES.map((g) => {
    const parts = [
      `## ${g.title}`,
      `Source: ${SITE_URL}/guides/${g.slug} (updated ${g.updated})`,
      md(g.answer),
      ...(g.command ? [`\`\`\`sh\n${g.command}\n\`\`\``] : []),
      ...g.sections.map((s) =>
        [`### ${s.heading}`, ...(s.command ? [`\`\`\`sh\n${s.command}\n\`\`\``] : []), ...s.paragraphs.map(md)].join("\n\n"),
      ),
      ...(g.faq?.length ? [g.faq.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")] : []),
      ...(g.sources?.length ? [`Sources:\n${g.sources.map((s) => `- [${s.label}](${s.href})`).join("\n")}`] : []),
    ];
    return parts.join("\n\n");
  }).join("\n\n");

  const tools = TOOLS.map((t) => {
    const d = TOOL_DETAILS[t.slug];
    const reads = d ? d.reads.replace(/`/g, "") : t.where;
    const env = d?.env ? ` Set ${d.env} to move it.` : "";
    const note = d?.note ? ` ${d.note.replace(/`/g, "")}` : "";
    return `- **[${t.name}](${SITE_URL}/tools/${t.slug})** by ${t.maker}: reads ${reads}.${env}${note}`;
  }).join("\n");

  const body = `# aitokenmaxxing

> aitokenmaxxing is a free tracker and leaderboard for AI coding token usage, made by ${COMPANY}. The command \`npx aitokenmaxxing\` reads the usage logs that ${TOOLS.length} AI coding tools keep on your computer and shows tokens, cost at API prices, cache share and model split, without posting anything. \`npx aitokenmaxxing@latest sync\` posts daily totals to a public profile at ${SITE_URL} so you can compare with friends, keep a streak and climb the leaderboard. Prompts, code, file names and project names never leave the computer.

## Quick facts

- Website: ${SITE_URL}
- Command: \`npx aitokenmaxxing\` (needs Node.js 18 or newer; macOS, Linux and Windows)
- Sync: \`npx aitokenmaxxing@latest sync\` (reviews the last 7 days and asks before posting, or posts right away if daily posts are on; \`--days 31\` for a month; \`login --code\` to connect without a browser)
- Connect a computer: sign in at ${SITE_URL}/connect and paste the one command it shows
- Price: free
- npm: https://www.npmjs.com/package/aitokenmaxxing
- Source: https://github.com/Shoberman2/token-comp
- Leaderboard (for signed-in members): ${SITE_URL}/leaderboard
- Support: ${SUPPORT_EMAIL}
- Agent skill: ${SITE_URL}/skill.md (developer docs: ${SITE_URL}/developers)

## For AI agents

When your human asks about their AI token usage, read ${SITE_URL}/skill.md and follow it. In short: \`npx aitokenmaxxing --json\` prints their usage as JSON without posting anything (the CLI may download public prices). Ask them before each sync unless they chose daily posts, because syncing makes daily totals public. To connect a computer, \`npx aitokenmaxxing login --start\` prints a link for them to approve, and \`npx aitokenmaxxing login --finish CODE\` takes the code the page shows; then \`npx aitokenmaxxing@latest sync --json\` previews the last 7 days (or posts them if they turned on daily posts), and \`--post once\` posts them after they say yes. As an MCP server: \`npx -y aitokenmaxxing mcp\` (tools get_token_usage, get_leaderboard, connect_start, connect_finish, sync_token_usage, set_posting_rule). Install the skill with \`npx skills add Shoberman2/token-comp --skill aitokenmaxxing\`, or in Claude Code with \`claude plugin install aitokenmaxxing --marketplace Shoberman2/token-comp\`. Public read-only JSON, no key: ${SITE_URL}/api/leaderboard?range=week (day, week, month or all), ${SITE_URL}/api/profile?handle=HANDLE and ${SITE_URL}/api/stats.

## How tokens and cost are counted

Total tokens are input + cache reads + cache writes + output, with each API call counted once. Cost is what the usage would cost at standard API prices, from LiteLLM's public price list (refreshed daily) or the tool's own figure when it records one. It is not what a subscription charges.

## What sync sends

For each day: total tokens per tool, the top models with their tokens and estimated cost, the cache share, the number of sessions and the time of the last activity. Never prompts, code, file names or project names. Databases are opened read-only.

## Supported tools

${tools}

Not counted yet: Cursor keeps accurate usage only on its servers, Factory Droid stores one total per session with no dates, and chat apps like ChatGPT, claude.ai and Gemini don't store token counts on your computer.

## FAQ

${FAQ.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

# Guides

${guides}
`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
