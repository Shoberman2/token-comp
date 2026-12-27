# aitokenmaxxing

**See how many tokens your AI coding agents burn, what that would cost, and where you rank.** One command reads the usage logs that Claude Code, Codex, Gemini CLI, GitHub Copilot, OpenCode and 20 more coding tools already keep on your computer. Sync your daily totals to [aitokenmaxxing.co](https://www.aitokenmaxxing.co) to keep a streak, follow friends, run a team board and climb the leaderboard.

```sh
npx aitokenmaxxing                 # show usage locally without posting it
npx aitokenmaxxing@latest sync     # post your last 7 days (asks first, unless daily posts are on)
```

New here? Sign in at [aitokenmaxxing.co/connect](https://www.aitokenmaxxing.co/connect), paste the one command it shows and press Enter.

Free. Needs Node.js 18 or newer on macOS, Linux or Windows. [npm](https://www.npmjs.com/package/aitokenmaxxing) · [Website](https://www.aitokenmaxxing.co) · [For developers](https://www.aitokenmaxxing.co/developers)

## What You Get

- Tokens and cost at API prices for today, the last 7 and 30 days, and all time, split by tool and model
- Cache share, reasoning tokens, subagent share, busiest hour, biggest day and session, and your Codex 5-hour and weekly limits
- A public profile with daily burns, a streak, followers and a feed
- Friend invite links and team boards, plus the global [leaderboard](https://www.aitokenmaxxing.co/leaderboard)

## Private By Design

By default, sync asks each time. Choose once, daily or not now. On a connected Mac, `npx aitokenmaxxing@latest posting remind` schedules a 9 PM confirmation, `posting daily` schedules automatic posting, and `posting ask` turns the schedule off. See the [CLI guide](cli/README.md) for other systems. Open your profile to flip through synced days, share a wallet image or invite a friend.

The command reads local logs and opens databases read-only. `npx aitokenmaxxing` keeps your usage on your computer. It can download LiteLLM’s public price list from GitHub to estimate costs. This request contains no usage logs. `sync` sends, for each day, tokens per tool, the top models with their tokens and estimated cost, the cache share, the number of sessions and the time of the last activity. Never prompts, code, file names or project names. Details: [how tokens and cost are counted](https://www.aitokenmaxxing.co/guides/how-tokens-and-cost-are-counted).

## Let Your Agent Set It Up

Paste this into Claude Code, Codex, OpenClaw or any agent that can run commands:

```text
Read https://www.aitokenmaxxing.co/skill.md and follow it to show me my AI token usage.
```

Or add it as a tool: `claude mcp add aitokenmaxxing -- npx -y aitokenmaxxing mcp` (listed in the [MCP Registry](https://registry.modelcontextprotocol.io) as `io.github.Shoberman2/aitokenmaxxing`). The agent asks before it posts, unless you choose daily posts.

## Development

This repo holds the website, the iPhone app, the command line tool and the agent skill.

```text
tokenizer/
├─ web/     Next.js 16 web app (www.aitokenmaxxing.co)
├─ ios/     Native SwiftUI app
├─ cli/     The aitokenmaxxing command (npm), no dependencies
└─ plugins/ Agent skill and Claude Code plugin (also served at /skill.md)
```

### Agent Skill

Coding agents can check and sync their human's token usage with the aitokenmaxxing skill in `plugins/aitokenmaxxing/skills/aitokenmaxxing`. The website serves the same files at [/skill.md](https://www.aitokenmaxxing.co/skill.md), [/heartbeat.md](https://www.aitokenmaxxing.co/heartbeat.md) and [/skill.json](https://www.aitokenmaxxing.co/skill.json), so editing them here updates the site on the next deploy. Bump the version in `plugins/aitokenmaxxing/.claude-plugin/plugin.json` and the skill's `metadata.version` together.

```bash
npx skills add Shoberman2/token-comp --skill aitokenmaxxing                 # any agent with Agent Skills
claude plugin install aitokenmaxxing --marketplace Shoberman2/token-comp    # Claude Code
claude plugin validate . && claude plugin validate ./plugins/aitokenmaxxing # check after edits
```

### Web

```bash
cd web
npm install
npm run dev
```

Open `http://localhost:3000`.

#### Theming

Both apps ship dark and light modes. The web app follows the system theme by default; the sun/moon toggle in the nav saves an explicit choice to `localStorage` (applied before first paint, no flash). The iOS app follows the system appearance, with a System/Dark/Light picker in Account settings.

#### Supabase

The web app requires Supabase for real sign-ups, posting, following, profile editing, and avatar upload. Without Supabase env vars, it intentionally starts empty and does not create fake accounts.

One-time provisioning (creates the project, applies schema, and wires env):

```bash
cd web
npx supabase projects create burnt --org-id <org-id> --db-password <pw> --region us-east-1
npx supabase link --project-ref <project-ref>
npx supabase db push

# local dev: fill these two values in web/.env.local
#   NEXT_PUBLIC_SUPABASE_URL          (dashboard → Project Settings → API)
#   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

# production: push the same two vars to Vercel
npx vercel env add NEXT_PUBLIC_SUPABASE_URL production
npx vercel env add NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY production
```

The migrations create:

- Supabase Auth-linked `profiles`
- `burns` token usage posts
- `follows`
- `ai_models`, including newly observed custom model names
- public avatar and burn-screenshot storage buckets with owner-scoped upload policies
- public best-token-day profile stats
- join codes for `/join/[code]`

### Validation

```bash
cd web
npm run lint
npm run build
```

### iOS

```bash
cd ios
xcodegen generate
open Burnt.xcodeproj
```

The iOS app uses the same account and API as the website. It includes secure Keychain session storage, automatic token refresh, sign-up/sign-in, profile editing, avatar upload, personalized feeds, posting, streaks, and leaderboards.

The simulator defaults to `http://localhost:3111`; set the `burnt.baseURL` UserDefaults key to override it. Device builds use the production API at `burnt-delta.vercel.app`. The public website is [aitokenmaxxing](https://www.aitokenmaxxing.co).
