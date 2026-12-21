import { TOOLS } from "./tools";

// Answer-first guides for the questions people ask search engines and AI assistants about
// AI coding token usage. The same text feeds the pages, their structured data and llms-full.txt.
//
// Paragraphs may use `code` and [links](/path). Facts about the command come from cli/README.md;
// facts about other products link to their source. Update `updated` when a guide changes.

export type GuideSection = { heading: string; paragraphs: string[]; command?: string };

export type Guide = {
  slug: string;
  /** The H1: the question or task, in Title Case. */
  title: string;
  /** Search result description, under about 160 characters. */
  description: string;
  /** The direct answer, first on the page: what an assistant should quote. */
  answer: string;
  /** The command to copy right under the answer, if there is one. */
  command?: string;
  published: string;
  updated: string;
  sections: GuideSection[];
  faq?: { q: string; a: string }[];
  sources?: { label: string; href: string }[];
  /** The tool page this guide belongs with. */
  tool?: string;
};

const toolCount = TOOLS.length;

export const GUIDES: Guide[] = [
  {
    slug: "what-is-tokenmaxxing",
    title: "What Is Tokenmaxxing?",
    description:
      "Tokenmaxxing means pushing your AI token use as high as it goes. Where the word came from, why critics push back, and how to see your own numbers.",
    answer:
      "Tokenmaxxing is slang for using as many AI tokens as you can, usually by running coding agents like Claude Code and Codex for hours or several at once. The word borrows the internet suffix -maxxing, meaning to max something out. Fans treat a big token count as proof they get the most out of AI. Critics say tokens measure spend, not results.",
    published: "2026-12-09",
    updated: "2026-12-09",
    sections: [
      {
        heading: "Where The Word Comes From",
        paragraphs: [
          "A token is a small chunk of text a model reads or writes, roughly three quarters of a word. Chatting with an assistant uses thousands. Coding agents changed the scale: they read whole codebases, run for hours on their own, and send the full conversation back to the model on every turn, so one person can burn millions of tokens a day.",
          "In early 2026 some large companies started ranking engineers by token use on internal leaderboards. Meta's, called Claudeonomics, handed out titles like Token Legend. The word spread from developer circles into the business press, and through 2026 Built In, Zapier and IBM all published explainers.",
        ],
      },
      {
        heading: "Why People Do It",
        paragraphs: [
          "The best way to learn what agents are good at is to use them a lot. People who hand agents bigger tasks, run several in parallel and let them work overnight find the limits faster than people who ask one question at a time. Companies that want their teams to adopt AI reward that.",
          "It's also a game. A daily number that goes up, a streak to keep and friends to beat is fun, which is why a public leaderboard works.",
        ],
      },
      {
        heading: "The Case Against It",
        paragraphs: [
          "A token count is a cost, not an outcome. Burning more tokens doesn't mean shipping more, and a team rewarded on tokens alone learns to waste them. Amazon shut its leaderboard down in May 2026 with a note not to use AI just for the sake of it, and IBM describes the trend as past its spring 2026 peak.",
          "Raw totals also mislead. Most of a coding agent's tokens are [cache reads](/guides/cache-read-tokens): the same conversation re-sent turn after turn at a fraction of the price. A long session can look enormous while costing little. The honest way to read a token number is next to its cache share, its cost and what it built.",
        ],
      },
      {
        heading: "See Your Own Number",
        command: "npx aitokenmaxxing@latest",
        paragraphs: [
          `aitokenmaxxing is a free tracker named after the trend. The command reads the usage logs ${toolCount} AI coding tools keep on your computer and shows your tokens, what they'd cost at API prices, your cache share and your model split, without posting anything.`,
          "Run `npx aitokenmaxxing@latest sync` to post your daily totals to a public profile, follow friends and see where you land on the [leaderboard](/leaderboard). Prompts, code, file names and project names never leave your computer.",
        ],
      },
    ],
    faq: [
      {
        q: "Is tokenmaxxing good or bad?",
        a: "Both. Heavy use is how people learn what AI agents can do, and a shared number makes that fun. As a performance metric on its own it backfires, because tokens measure cost rather than results. Track tokens alongside cost and what got built.",
      },
      {
        q: "Who started tokenmaxxing?",
        a: "Nobody owns it. The word grew out of developer slang in 2026 as agentic coding tools like Claude Code and Codex made huge token counts normal, and it spread when companies began ranking employees by token use.",
      },
      {
        q: "How do I track my own tokens?",
        a: `Run npx aitokenmaxxing in a terminal. It reads the local usage logs of ${toolCount} AI coding tools, including Claude Code, Codex and Gemini CLI, and shows your totals without posting anything. Add sync to post daily totals to your profile.`,
      },
    ],
    sources: [
      { label: "IBM Think: What is tokenmaxxing?", href: "https://www.ibm.com/think/topics/tokenmaxxing" },
      { label: "Built In: Tokenmaxxing explained", href: "https://builtin.com/articles/ai-tokenmaxxing" },
      { label: "Zapier: The perils of tokenmaxxing", href: "https://zapier.com/blog/tokenmaxxing/" },
    ],
  },
  {
    slug: "claude-code-token-usage",
    title: "How To Check Your Claude Code Token Usage",
    description:
      "See every token Claude Code has used, what it would cost at API prices and how much came from cache, with one command. Works on Pro, Max and API plans.",
    answer:
      "Run `npx aitokenmaxxing` in a terminal. It reads the logs Claude Code keeps in ~/.claude/projects and shows your tokens for today, the last 7 and 30 days and all time, what they'd cost at API prices, your cache share and your split by model. Your usage stays local unless you sync. The CLI may download public prices from GitHub.",
    command: "npx aitokenmaxxing@latest",
    published: "2026-12-09",
    updated: "2026-12-09",
    tool: "claude-code",
    sections: [
      {
        heading: "Where Claude Code Keeps Its Usage",
        paragraphs: [
          "Claude Code writes every session to a JSONL file under `~/.claude/projects`, or under each folder in `CLAUDE_CONFIG_DIR` if you set it. Each model call records its input, output, cache read and cache write tokens.",
          "Adding those lines up yourself overcounts. Claude Code writes the same call more than once, one line per content block and again when a session is resumed. aitokenmaxxing counts each API call once.",
        ],
      },
      {
        heading: "What The Command Shows",
        paragraphs: [
          "Tokens and cost for today, the last 7 and 30 days and all time, a daily sparkline, and a split by tool and by model. It also shows how much of what the models read came from cache, how many tokens they read for each one they wrote, how much of their output was thinking, and how much your subagents burned.",
          "Then the fun part: your biggest day, biggest session, streak, busiest hour and hungriest project. Add `--json` to get all of it as JSON.",
        ],
      },
      {
        heading: "Claude Code's Own Usage Screen",
        paragraphs: [
          "Inside Claude Code, `/usage` shows the current session and, on a Pro or Max plan, how much of your plan limits you've used. In recent versions `/cost` and `/stats` open tabs of the same screen. It's the place to check your limits; see [Anthropic's cost docs](https://code.claude.com/docs/en/costs).",
          "aitokenmaxxing adds what that screen doesn't: one history across every AI coding tool you use, cost at API prices for every model, and a profile you can compare with friends.",
        ],
      },
      {
        heading: "Keep More Than 30 Days",
        paragraphs: [
          "Claude Code deletes logs older than 30 days unless you raise `cleanupPeriodDays` in its settings, so \"all time\" starts at your oldest log. Syncing keeps each day on your profile after the log is gone.",
        ],
      },
      {
        heading: "Compare With Friends",
        command: "npx aitokenmaxxing@latest sync",
        paragraphs: [
          "Review your last 7 days. It asks before it posts, unless you turned on daily posts. The first time, approve the computer in your browser. Follow friends and your Claude Code tokens count toward the [leaderboard](/leaderboard) with every other tool you use.",
        ],
      },
    ],
    faq: [
      {
        q: "Does it work with a Claude Pro or Max subscription?",
        a: "Yes. It reads the logs Claude Code keeps on your computer whatever your plan. The cost it shows is what the same usage would cost on the API, not what your subscription charges.",
      },
      {
        q: "Does it count Claude Code subagents?",
        a: "Yes. Subagent calls are in the same logs, and the command shows how much your subagents burned on their own line.",
      },
      {
        q: "Why is my Claude Code token count so high?",
        a: "Most of it is cache reads. Claude Code re-sends the whole conversation on every turn and Anthropic serves the repeated part from cache at a fraction of the input price, so totals in the hundreds of millions can cost far less than they look.",
      },
    ],
    sources: [
      { label: "Anthropic: Manage costs effectively in Claude Code", href: "https://code.claude.com/docs/en/costs" },
    ],
  },
  {
    slug: "codex-token-usage",
    title: "How To Check Your Codex Token Usage",
    description:
      "See your Codex tokens by day and model, what they'd cost at API prices, and your 5-hour and weekly limits, with one command and no sign-up.",
    answer:
      "Run `npx aitokenmaxxing` in a terminal. It reads the session logs Codex keeps in ~/.codex/sessions and archived_sessions and shows your tokens by day and model, what they'd cost at API prices, your cache share, and your 5-hour and weekly limits as of your last Codex turn.",
    command: "npx aitokenmaxxing@latest",
    published: "2026-12-09",
    updated: "2026-12-09",
    tool: "codex",
    sections: [
      {
        heading: "Where Codex Keeps Its Usage",
        paragraphs: [
          "Codex writes each session to JSONL files under `~/.codex/sessions` and `~/.codex/archived_sessions`, or under `CODEX_HOME` if you set it. Its token count events carry the last call's usage, the thread's running total and your account's rate limits.",
          "Codex repeats its token counts and replays them in forked sessions, so a simple sum overcounts. aitokenmaxxing counts each call once, and when OpenCode or OpenClaw drives Codex, the call is counted once, under Codex.",
        ],
      },
      {
        heading: "Your 5-Hour And Weekly Limits",
        paragraphs: [
          "Because Codex records your plan limits in its logs, the command shows how much of your 5-hour and weekly windows you'd used as of your last Codex turn, next to your token totals. Inside Codex, `/status` shows the current session.",
        ],
      },
      {
        heading: "Compare With Friends",
        command: "npx aitokenmaxxing@latest sync",
        paragraphs: [
          "Sync posts your daily totals to your profile, one burn per day. Your Codex tokens count toward the [leaderboard](/leaderboard) together with Claude Code, Gemini CLI and every other tool you use.",
        ],
      },
    ],
    faq: [
      {
        q: "Does it count Codex cloud tasks?",
        a: "It counts what Codex records on your computer. Tasks that run only in the cloud don't leave a local log, so they aren't counted.",
      },
      {
        q: "Does it work with a ChatGPT plan?",
        a: "Yes. It reads local logs whatever your plan. The cost shown is what the same usage would cost on the API, not what your plan charges.",
      },
    ],
  },
  {
    slug: "cache-read-tokens",
    title: "Why Are Most AI Coding Tokens Cache Reads?",
    description:
      "Coding agents re-send the whole conversation every turn, and providers serve the repeat from cache. Why 90% or more of your tokens are cache reads, and what it costs.",
    answer:
      "Coding agents send the whole conversation back to the model on every turn: your instructions, every file they've read and every earlier reply. Providers keep that repeated prefix in a cache and bill it at a fraction of the normal input price, so it's normal for 90% or more of a coding agent's tokens to be cache reads.",
    published: "2026-12-09",
    updated: "2026-12-09",
    sections: [
      {
        heading: "How A Coding Agent Spends Tokens",
        paragraphs: [
          "A model has no memory between requests. To take its next step, an agent sends everything so far: the system prompt, your request, the files it opened, the commands it ran and what came back. A session that has read fifty files sends them again on every turn.",
          "So input grows with every turn while output stays small. After an hour of work, a single step can re-send hundreds of thousands of tokens to write a few hundred.",
        ],
      },
      {
        heading: "What Prompt Caching Does",
        paragraphs: [
          "Providers store the processed start of a recent request. When the next request begins with the same text, that part is read from cache instead of processed again. Writing to the cache costs a little more than normal input; reading from it costs much less. Anthropic bills cache reads at 10% of the normal input price or less, depending on the model, and a cache entry expires after a few idle minutes unless a longer lifetime is paid for.",
          "Coding agents are built around this. Each turn repeats the last turn's prefix and adds a little, so nearly everything is a cache hit.",
        ],
      },
      {
        heading: "What It Means For Your Numbers",
        paragraphs: [
          "Your total is mostly cache, so it says more about how long your sessions ran than how much work got done. Your cost is mostly fresh input, output and cache writes. That's why aitokenmaxxing shows your cache share and how many tokens the models read for each one they wrote next to every total, and why a [huge day](/leaderboard) can cost less than it looks.",
        ],
      },
      {
        heading: "How To Burn Fewer Tokens",
        paragraphs: [
          "Start a fresh session for each new task instead of one endless thread. Keep agents from reading huge generated files and logs. Use your tool's compact or clear command when a conversation drifts. Each of these shrinks what gets re-sent every turn.",
        ],
      },
    ],
    faq: [
      {
        q: "Are cache read tokens free?",
        a: "No, but they're cheap. Providers bill them at a fraction of the normal input price. Anthropic charges 10% of the input price or less depending on the model; check each provider's pricing page for the exact rate.",
      },
      {
        q: "Do cache reads count against my plan limits?",
        a: "Plans measure usage differently and don't always publish how cache counts. The API price is the clearest comparison, which is why aitokenmaxxing shows cost at API prices.",
      },
    ],
    sources: [
      { label: "Anthropic: Prompt caching", href: "https://platform.claude.com/docs/en/build-with-claude/prompt-caching" },
      { label: "Anthropic: Pricing", href: "https://platform.claude.com/docs/en/about-claude/pricing" },
    ],
  },
  {
    slug: "how-tokens-and-cost-are-counted",
    title: "How aitokenmaxxing Counts Tokens And Cost",
    description:
      "Total tokens are input, cache reads, cache writes and output, each call counted once. Cost uses public API prices. The full method, and what isn't counted.",
    answer:
      "Total tokens are input + cache reads + cache writes + output, the same parts each provider bills, with every API call counted once. Cost is what that usage would cost at standard API prices, from LiteLLM's public price list or the tool's own figure when it records one. It isn't what your subscription charges.",
    published: "2026-12-09",
    updated: "2026-12-09",
    sections: [
      {
        heading: "Each Call Counted Once",
        paragraphs: [
          "Several tools write the same call to their logs more than once. Claude Code writes one line per content block and again when a session is resumed. Codex repeats its token counts and replays them in forked sessions. OpenCode, Pi and others copy calls into forks. aitokenmaxxing removes the repeats, and when OpenCode or OpenClaw drives Claude Code or Codex, the call is counted once, under Claude Code or Codex.",
        ],
      },
      {
        heading: "Where Prices Come From",
        paragraphs: [
          "Costs use [LiteLLM's public price list](https://github.com/BerriAI/litellm/blob/main/model_prices_and_context_window.json), refreshed once a day, priced per token type: input, cache read, cache write and output. When a tool records its own cost, as Grok Build, OpenCode and Pi do, that figure is used instead.",
        ],
      },
      {
        heading: "API Price, Not Your Bill",
        paragraphs: [
          "Many people pay a flat subscription, so the cost shown is not what you paid. It's what the same usage would cost on the API, which puts every tool and model on one scale. Use it to compare days, tools and people, not to check an invoice.",
        ],
      },
      {
        heading: "What Isn't Counted Yet",
        paragraphs: [
          "Cursor keeps accurate usage only on its servers. Factory Droid stores one total per session with no dates. Chat apps like ChatGPT, claude.ai and Gemini don't store token counts on your computer. See [every supported tool](/tools).",
        ],
      },
      {
        heading: "What Leaves Your Computer",
        paragraphs: [
          "Nothing, until you run `npx aitokenmaxxing@latest sync`. Then, for each day: total tokens per tool, the top models with their tokens and estimated cost, the cache share, the number of sessions and the time of the last activity. Never prompts, code, file names or project names. Databases are opened read-only. The command's source is public on [GitHub](https://github.com/Shoberman2/token-comp).",
        ],
      },
    ],
  },
];

export function guideBySlug(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}

export function guideForTool(toolSlug: string): Guide | undefined {
  return GUIDES.find((g) => g.tool === toolSlug);
}

/** Inline `code` and [label](href) to plain text, for structured data and llms-full.txt. */
export function plainText(text: string): string {
  return text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1").replace(/`([^`]+)`/g, "$1");
}

/** Inline [label](/path) links to absolute markdown links, for llms-full.txt. */
export function markdownText(text: string, siteUrl: string): string {
  return text.replace(/\[([^\]]+)\]\((\/[^)]*)\)/g, (_, label: string, path: string) => `[${label}](${siteUrl}${path})`);
}
