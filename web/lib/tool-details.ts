// What `npx aitokenmaxxing` reads for each tool, in more detail than lib/tools.ts, for the
// /tools/[slug] pages and llms-full.txt. Taken from cli/README.md and cli/lib/sources; keep in
// step with them. Tools without an entry fall back to `where` from lib/tools.ts.

export type ToolDetail = {
  /** The files or database the command reads. */
  reads: string;
  /** An environment variable that moves where the tool keeps its data. */
  env?: string;
  /** One thing worth knowing about how this tool's usage is counted. */
  note?: string;
};

const EDITORS = "VS Code, Cursor, Windsurf, VSCodium, Trae and Kiro";

export const TOOL_DETAILS: Record<string, ToolDetail> = {
  "claude-code": {
    reads: "the session logs in `~/.claude/projects`",
    env: "CLAUDE_CONFIG_DIR",
    note: "Claude Code writes the same call to its log more than once, so each call is counted once. Your subagents' share is shown on its own line. Claude Code deletes logs older than 30 days unless you raise `cleanupPeriodDays`.",
  },
  codex: {
    reads: "the session logs in `~/.codex/sessions` and `~/.codex/archived_sessions`",
    env: "CODEX_HOME",
    note: "Codex repeats its token counts and replays them in forked sessions, so each call is counted once. Your 5-hour and weekly limits are shown as of your last Codex turn.",
  },
  "gemini-cli": {
    reads: "the chat recordings in `~/.gemini/tmp/*/chats`",
    env: "GEMINI_CLI_HOME",
  },
  "github-copilot": {
    reads: "Copilot CLI's usage records in `~/.copilot` and VS Code's Copilot Chat sessions",
    env: "COPILOT_HOME",
  },
  "grok-build": {
    reads: "the `usage.json` file in each session folder under `~/.grok/sessions`",
    note: "Grok Build records its own cost for each turn, and that figure is used instead of a price list.",
  },
  opencode: {
    reads: "OpenCode's database and message files in `~/.local/share/opencode`",
    env: "OPENCODE_DB",
    note: "OpenCode records its own cost, which is used when present. When OpenCode drives Claude Code or Codex, the call is counted once, under Claude Code or Codex.",
  },
  amp: {
    reads: "the thread files in `~/.local/share/amp/threads`",
  },
  cline: {
    reads: `Cline's task folders in ${EDITORS}, plus Cline's CLI sessions in \`~/.cline/data/sessions\``,
  },
  "roo-code": {
    reads: `Roo Code's task folders in ${EDITORS}`,
  },
  "kilo-code": {
    reads: `Kilo Code's task folders in ${EDITORS}, plus Kilo's database`,
  },
  "qwen-code": {
    reads: "the chat journals in `~/.qwen/projects/*/chats`",
  },
  "kimi-cli": {
    reads: "the sessions in `~/.kimi/sessions` and `~/.kimi-code/sessions`",
  },
  openclaw: {
    reads: "the agent transcripts in `~/.openclaw/agents`",
    env: "OPENCLAW_STATE_DIR",
    note: "When OpenClaw drives Claude Code or Codex, the call is counted once, under Claude Code or Codex.",
  },
  pi: {
    reads: "the session files in `~/.pi/agent/sessions`",
    env: "PI_CODING_AGENT_DIR",
    note: "Pi records its own cost, which is used instead of a price list.",
  },
  goose: {
    reads: "Goose's `sessions.db` database",
  },
  kiro: {
    reads: "the Kiro CLI's `data.sqlite3` database",
  },
  antigravity: {
    reads: "the conversation databases (`conversations/*.db`) that the Antigravity CLI and IDE keep under `~/.gemini`",
  },
  augment: {
    reads: "Auggie CLI's session files in `~/.augment/sessions`",
    note: "Each finished turn is counted from its last measured token snapshot.",
  },
  codebuddy: {
    reads: "the CLI and WebUI transcripts in `~/.codebuddy/projects`",
  },
  codebuff: {
    reads: "the chat history in `~/.config/manicode/projects`",
    note: "Only turns with a date and token counts recorded on the turn itself are counted. Credits are skipped.",
  },
  "devin-cli": {
    reads: "the session logs in `~/.local/share/devin/cli/sessions` (`%APPDATA%/devin/cli/sessions` on Windows)",
  },
  "iflow-cli": {
    reads: "the project transcripts in `~/.iflow/projects`",
    env: "IFLOW_HOME",
    note: "iFlow CLI saves only input and output counts, so there are no cache numbers for it.",
  },
  junie: {
    reads: "the event logs in `~/.junie/sessions`",
  },
  "muse-code": {
    reads: "the session logs in `~/.local/share/muse/sessions`",
    note: "Child sessions are counted too.",
  },
  qoder: {
    reads: "the transcripts in `~/.qoder/projects` and `~/.qoder-cn/projects`",
    note: "Transcripts that hide their token counts are skipped.",
  },
};
