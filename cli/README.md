# aitokenmaxxing

See how many tokens you burn across your AI coding tools, with stats only your logs know. Post your real daily totals to [aitokenmaxxing](https://www.aitokenmaxxing.co) if you want to.

```sh
npx aitokenmaxxing                 # show usage locally without posting it
npx aitokenmaxxing@latest sync     # post your last 7 days (asks first, unless daily posts are on)
```

New here? Sign in at [aitokenmaxxing.co/connect](https://www.aitokenmaxxing.co/connect) and paste the one command it shows.

## For AI Agents

Coding agents can read [aitokenmaxxing.co/skill.md](https://www.aitokenmaxxing.co/skill.md) and follow it. Everything has a form an agent can drive:

- `npx aitokenmaxxing --json` prints your usage as JSON. Usage stays local. The CLI may download public prices from GitHub.
- `npx aitokenmaxxing login --start` prints a link and exits. You approve it in your browser, and the page shows a code. The agent finishes with `npx aitokenmaxxing login --finish <code>`, so nothing waits in between.
- Under the ask rule, `npx aitokenmaxxing@latest sync --json` and the MCP tool `sync_token_usage` preview what would go on your public profile and in your friends' feeds. There is nothing to ask about if the window has no usage.
- By default, agents ask each time. They offer post this time (`--post once` or `post: "once"`), post every day without asking (`--post daily` or `post: "daily"`), or not now. Over MCP, the approval names the `previewId` of the preview you saw. If you choose not now, they skip the upload and wait until tomorrow to ask again.
- `npx aitokenmaxxing@latest posting` shows your rule. Set it with `posting ask` or `posting daily`, or use the MCP tool `set_posting_rule`. Check the returned schedule before setting up an agent heartbeat.
- `npx aitokenmaxxing mcp` serves six tools. They are `get_token_usage`, `get_leaderboard`, `connect_start`, `connect_finish`, `sync_token_usage` and `set_posting_rule`.

```sh
claude mcp add aitokenmaxxing -- npx -y aitokenmaxxing mcp
```

Any other MCP client: `{"command": "npx", "args": ["-y", "aitokenmaxxing", "mcp"]}`.

## What it shows

- Tokens and cost at standard API prices for today, the last 7 and 30 days, and all time
- A daily sparkline, a split by tool and by model
- How much of what the models read came from cache, how many tokens they read for each one they wrote, and how much of their output was thinking
- How much your Claude Code subagents burned
- Your biggest day, biggest session, streak, busiest hour and hungriest project
- Your Codex 5-hour and weekly limits, as of your last Codex turn

`--json` prints all of it as JSON.

## How it counts

It reads the logs these tools keep on your computer. Tools you don't use are skipped.

| Tool | Where it looks |
|---|---|
| Claude Code | `~/.claude/projects` (or `CLAUDE_CONFIG_DIR`) |
| Codex | `~/.codex/sessions` and `archived_sessions` (or `CODEX_HOME`) |
| Grok Build | `~/.grok/sessions` |
| Gemini CLI | `~/.gemini/tmp/*/chats` (or `GEMINI_CLI_HOME`) |
| OpenCode | `~/.local/share/opencode` database and message files (or `OPENCODE_DB`) |
| GitHub Copilot | Copilot CLI's `~/.copilot` (or `COPILOT_HOME`) and VS Code's Copilot Chat sessions |
| Amp | `~/.local/share/amp/threads` |
| Cline, Roo Code, Kilo Code | Their task folders in VS Code, Cursor, Windsurf, VSCodium, Trae and Kiro, plus Cline's CLI and Kilo's database |
| Qwen Code | `~/.qwen/projects/*/chats` |
| Kimi CLI | `~/.kimi/sessions` and `~/.kimi-code/sessions` |
| OpenClaw | `~/.openclaw/agents` (or `OPENCLAW_STATE_DIR`) |
| Pi | `~/.pi/agent/sessions` (or `PI_CODING_AGENT_DIR`) |
| Goose | Goose's `sessions.db` |
| Kiro | Kiro CLI's `data.sqlite3` |
| Antigravity | Antigravity CLI and IDE `conversations/*.db` under `~/.gemini` |
| Augment | Auggie CLI's `~/.augment/sessions` |
| CodeBuddy | `~/.codebuddy/projects` CLI and WebUI transcripts |
| Codebuff | `~/.config/manicode/projects` chat history with dated, directly recorded counts |
| Devin CLI | `~/.local/share/devin/cli/sessions/*/log.jsonl` (or `%APPDATA%/devin/cli/sessions` on Windows) |
| iFlow CLI | `~/.iflow/projects` (or `IFLOW_HOME`), when the assistant transcript includes counts |
| Junie | `~/.junie/sessions/*/events.jsonl` |
| Muse Code | `~/.local/share/muse/sessions` |
| Qoder | `~/.qoder/projects` and `~/.qoder-cn/projects` when the transcript includes counts |

`~/.local/share` is `$XDG_DATA_HOME` when set. Databases are opened read-only; nothing a tool keeps is changed.

- Each API call is counted once. Claude Code writes the same call to its log more than once (one line per content block, and again when a session is resumed), Codex repeats its token counts and replays them in forked sessions, and OpenCode, Pi and others copy calls into forks. When OpenCode or OpenClaw drives Claude Code or Codex, the call is counted once, under Claude Code or Codex.
- Total tokens are input + cache reads + cache writes + output, the same as each provider bills.
- Costs use [LiteLLM's public price list](https://github.com/BerriAI/litellm/blob/main/model_prices_and_context_window.json), cached for a day, or the tool's own figure when it records one (Grok Build, OpenCode, Pi and others). They're what the same usage would cost on the API, not what your plan charges.

Not counted yet: Cursor keeps accurate usage only on its servers, Factory Droid stores one total per session with no dates, and chat apps (ChatGPT, claude.ai, Gemini) don't store token counts on your computer.

Claude Code and Codex logs can run to many gigabytes, so the first run can take a few minutes. After that it reads only what was added: what it counted is kept in `~/.cache/aitokenmaxxing` (or `$XDG_CACHE_HOME/aitokenmaxxing`), readable only by you. That holds token counts, times, model names, call and session ids, log paths, project folder names and Codex plan limits. It never holds prompts or code, and it never leaves your computer. You can delete it at any time; the next run reads everything again.

Claude Code deletes logs older than 30 days unless `cleanupPeriodDays` is raised in its settings, so "all time" starts at your oldest log.

## Sync

The easiest way to connect: sign in at [aitokenmaxxing.co/connect](https://www.aitokenmaxxing.co/connect), paste the one command it shows into your terminal and press Enter to post. The command carries a one-time code for your account that lasts an hour, so don't share it. It shows your dates and total before you press Enter. Press 2 for daily posts or 3 to skip.

At a terminal, `npx aitokenmaxxing@latest sync` previews your dates and total before you choose, unless daily posts are on. Press 1 to post once, 2 to opt in to daily posts, or Enter to skip. You also approve this computer in your browser the first time you connect. With redirected output, pass `--post once` or `--post daily` to post, or set your rule to daily. Each synced day becomes one post on your profile, updated every time you sync.

It sends, for each day: total tokens per tool, the top models with their tokens and estimated cost, the cache share, the number of sessions and the time of the last activity. It never sends prompts, code, file names or project names.

- `--days <1-31>` syncs more days (default 7)
- `npx aitokenmaxxing login --code` connects a computer without a browser (paste a code)
- `npx aitokenmaxxing logout` disconnects this computer

The connection is saved in `~/.config/aitokenmaxxing/config.json`, readable only by you.

## Daily posting

On a connected Mac, choose one setting per computer.

- `npx aitokenmaxxing@latest posting remind` asks at 9 PM local time. You can post once or skip. A timeout skips.
- `npx aitokenmaxxing@latest posting daily` explicitly allows automatic posts and installs a 9 PM job. Run this again if you had the old daily preference or updated Node or the CLI.
- `npx aitokenmaxxing@latest posting ask` cancels the schedule and restores confirmation on manual sync.
- `npx aitokenmaxxing@latest posting` reports the rule, schedule status and last scheduled outcome.

The Mac runs a local copy of the CLI through launchd while you are logged in. A sleeping Mac catches up on wake. A scheduled sync covers the last completed day through today, up to 31 days and never before the day you enabled it. This includes late sessions without posting earlier days. If a run fails, sync manually or wait for the next run. No schedule starts on installation, login or a one-time post.

On Linux and Windows, the daily rule authorizes sync without a prompt. Schedule `npx aitokenmaxxing@latest sync --days 2 --json` through your agent or system scheduler. Without a scheduler, the command runs only when called.

## License

MIT, copyright SparkTech Studios, Inc. See `LICENSE` and `THIRD_PARTY_NOTICES.md`. aitokenmaxxing is not affiliated with or endorsed by the makers of the tools it reads. By syncing, you agree to the [Terms](https://www.aitokenmaxxing.co/terms) and [Privacy Policy](https://www.aitokenmaxxing.co/privacy).
