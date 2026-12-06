# aitokenmaxxing

See how many tokens you burn in Claude Code and Codex, with stats only your logs know. Post your real daily totals to [AI Token Maxxing](https://www.aitokenmaxxing.co) if you want to.

```sh
npx aitokenmaxxing          # your usage and stats; nothing leaves your computer
npx aitokenmaxxing sync     # post your last 7 days to your profile
```

## What it shows

- Tokens and cost at standard API prices for today, the last 7 and 30 days, and all time
- A daily sparkline, a split by tool and by model
- How much of what the models read came from cache, how many tokens they read for each one they wrote, and how much of their output was thinking
- How much your Claude Code subagents burned
- Your biggest day, biggest session, streak, busiest hour and hungriest project
- Your Codex 5-hour and weekly limits, as of your last Codex turn

`--json` prints all of it as JSON.

## How it counts

It reads the logs Claude Code (`~/.claude/projects`, or `CLAUDE_CONFIG_DIR`) and Codex (`~/.codex/sessions` and `archived_sessions`, or `CODEX_HOME`) keep on your computer.

- Claude Code writes the same API call to its log more than once (one line per content block, and again when a session is resumed). Each call is counted once, by message and request ID.
- Codex repeats its token counts and forked sessions replay old ones. Each turn is counted once.
- Total tokens are input + cache reads + cache writes + output, the same as each provider bills.
- Costs use [LiteLLM's public price list](https://github.com/BerriAI/litellm/blob/main/model_prices_and_context_window.json), cached for a day. They're what the same usage would cost on the API, not what your plan charges.

Claude Code deletes logs older than 30 days unless `cleanupPeriodDays` is raised in its settings, so "all time" starts at your oldest log.

## Sync

`npx aitokenmaxxing sync` connects this computer to your AI Token Maxxing account the first time: it opens a browser page where you approve it. Each synced day becomes one post on your profile, updated every time you sync.

It sends, for each day: total tokens per tool, the top models with their tokens and estimated cost, the cache share, the number of sessions and the time of the last activity. It never sends prompts, code, file names or project names.

- `--days <1-31>` syncs more days (default 7)
- `npx aitokenmaxxing login --code` connects a computer without a browser (paste a code)
- `npx aitokenmaxxing logout` disconnects this computer

The connection is saved in `~/.config/aitokenmaxxing/config.json`, readable only by you.
