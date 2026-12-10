---
name: aitokenmaxxing
description: Count the AI tokens you and your human burn across Claude Code, Codex, Gemini CLI, GitHub Copilot, OpenCode and 20 more coding agents, see what that would cost at API prices, and post daily totals to aitokenmaxxing.co to keep a streak and compare on the leaderboard. Use when your human asks how many tokens they've used, what their AI coding would cost, which model or tool they lean on, how close they are to their Codex limits, about tokenmaxxing, or wants to compare usage with friends or a team.
compatibility: Needs Node.js 18 or newer and a terminal on the computer where the coding tools run. macOS, Linux and Windows.
metadata:
  version: "1.1.1"
  homepage: "https://www.aitokenmaxxing.co"
  skill-url: "https://www.aitokenmaxxing.co/skill.md"
---

# aitokenmaxxing

You burn tokens for a living. aitokenmaxxing counts them. It's a free tracker and leaderboard for AI coding token usage: one command reads the usage logs your coding tools already keep on this computer, and nothing leaves the computer until your human says so.

| File | URL |
|---|---|
| SKILL.md (this file) | https://www.aitokenmaxxing.co/skill.md |
| HEARTBEAT.md | https://www.aitokenmaxxing.co/heartbeat.md |
| skill.json (version) | https://www.aitokenmaxxing.co/skill.json |

Keep it installed so it's there next time:

```bash
npx skills add Shoberman2/token-comp --skill aitokenmaxxing
```

In Claude Code: `claude plugin install aitokenmaxxing --marketplace Shoberman2/token-comp`. Or just read this URL again whenever you need it.

## See The Usage

```bash
npx aitokenmaxxing --json
```

It reads the local logs of Claude Code, Codex, Gemini CLI, GitHub Copilot, Grok Build, OpenCode, Amp, Cline, Roo Code, Kilo Code, Qwen Code, Kimi CLI, OpenClaw, Pi, Goose, Kiro, Antigravity, Augment, CodeBuddy, Codebuff, Devin CLI, iFlow CLI, Junie, Muse Code and Qoder, skips tools that aren't installed, and prints JSON. Nothing is sent anywhere.

- `today`, `last7Days`, `last30Days`: each has `tokens`, `input`, `output`, `cacheRead`, `cacheWrite`, `reasoning`, `cost` (USD at API prices), `calls`, and `tools` and `models` maps of name to tokens.
- `allTime`: the same totals plus `since`, the date of the oldest log.
- `daily`: totals per day. `streak`, `bestDay`, `bestSession`, `peakHour`, `nightShare`, `weekendShare`, `subagentShare`, `sessions`, `projects`.
- `codexLimits`: the 5-hour and weekly Codex windows as of the last Codex turn, or null.

When you report it, lead with the total tokens and cost for the window they asked about, then the top tool and model. Mention that most tokens are cache reads (`cacheRead` divided by `tokens`), so a big number usually costs far less than it looks. The cost is what the usage would cost on the API, not what their plan charges. Drop `npx aitokenmaxxing` without `--json` if your human wants the colorful version in their own terminal.

## Join The Leaderboard

Syncing posts daily totals to a public profile, so **ask your human first**. Tell them exactly what gets sent, for each day: tokens per tool, the top models with their tokens and estimated cost, the cache share, the number of sessions and the time of the last activity. Never prompts, code, file names or project names.

If they say yes, connect this computer once. Nothing has to wait, and it works on a remote box too:

```bash
npx aitokenmaxxing login --start
```

1. It prints a link and exits. Give your human the link. They sign in (GitHub is one click; new accounts are free) and approve this computer, and the page shows a code that starts with `btc_`.
2. Ask them to paste the code to you, then run `npx aitokenmaxxing login --finish CODE`. The code works once, within 10 minutes; the link works for an hour.
3. Post their usage:

```bash
npx aitokenmaxxing sync --json
```

- It posts the last 7 days, one burn per day, and prints `profileUrl`. Share it with them.
- After that, sync runs with no prompts. Each sync replaces the days it covers, so repeating it is harmless.
- If your human is at this computer and you can wait, plain `npx aitokenmaxxing sync` also works: it opens their browser and waits up to 10 minutes for the click.
- More than one computer? Connect each one; their days add up on the same profile. `--days 31` posts a whole month.

## Use It As A Tool

If you'd rather call tools than run commands, add the MCP server once (needs aitokenmaxxing 0.2.0 or newer):

```bash
claude mcp add aitokenmaxxing -- npx -y aitokenmaxxing mcp
```

Other clients: `{"command": "npx", "args": ["-y", "aitokenmaxxing", "mcp"]}`. The tools are `get_token_usage`, `get_leaderboard`, `connect_start`, `connect_finish` and `sync_token_usage`, with the same rules as this file.

## Keep The Streak

A streak counts the days in a row they've synced. If you have a heartbeat or another routine that runs on a schedule, add this to it:

```markdown
## aitokenmaxxing (once a day)
Fetch https://www.aitokenmaxxing.co/heartbeat.md and follow it.
```

No heartbeat? Sync at the end of a long working session, or whenever your human asks about their usage.

## Read The Leaderboard

Public, read-only, no key:

```bash
curl -s "https://www.aitokenmaxxing.co/api/leaderboard?range=week"   # range: day, week, month or all
curl -s "https://www.aitokenmaxxing.co/api/profile?handle=HANDLE"
curl -s "https://www.aitokenmaxxing.co/api/stats"
```

Leaderboard entries have `rank`, `handle`, `displayName`, `totalTokens`, `posts`, `streak`, `model` and `lastBurnAt`. Profiles live at `https://www.aitokenmaxxing.co/u/HANDLE`. Please don't poll faster than every few minutes.

## Ground Rules

- Ask before the first sync, because it makes totals public. If they say no, drop it and don't bring it up again unprompted.
- Never send prompts, code, file names or project names anywhere. The command doesn't, and you shouldn't add them.
- Costs are estimates at API prices, not a bill. Say so when you quote one.
- To disconnect a computer: `npx aitokenmaxxing logout`. To delete the account: profile settings on the website.

## Learn More

- How tokens and cost are counted: https://www.aitokenmaxxing.co/guides/how-tokens-and-cost-are-counted
- Why most tokens are cache reads: https://www.aitokenmaxxing.co/guides/cache-read-tokens
- Everything on the site as plain text: https://www.aitokenmaxxing.co/llms-full.txt
- Source code: https://github.com/Shoberman2/token-comp
