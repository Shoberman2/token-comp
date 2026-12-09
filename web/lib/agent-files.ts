import fs from "node:fs";
import path from "node:path";
import { SITE_URL } from "./site";

// The agent skill lives once, in plugins/aitokenmaxxing at the repo root, where skill installers
// (npx skills add, the Claude Code plugin marketplace) find it. The site serves the same files at
// /skill.md, /heartbeat.md and /skill.json. Routes that use this are static, so the files are read
// once at build time (Vercel's build includes files outside web/).

const SKILL_DIR = path.join(process.cwd(), "..", "plugins", "aitokenmaxxing", "skills", "aitokenmaxxing");
const PLUGIN_JSON = path.join(process.cwd(), "..", "plugins", "aitokenmaxxing", ".claude-plugin", "plugin.json");

export function readSkillFile(name: "SKILL.md" | "HEARTBEAT.md"): string {
  return fs.readFileSync(path.join(SKILL_DIR, name), "utf8");
}

export function skillManifest() {
  const plugin = JSON.parse(fs.readFileSync(PLUGIN_JSON, "utf8")) as { version: string; description: string };
  return {
    name: "aitokenmaxxing",
    version: plugin.version,
    description: plugin.description,
    homepage: SITE_URL,
    files: {
      "SKILL.md": `${SITE_URL}/skill.md`,
      "HEARTBEAT.md": `${SITE_URL}/heartbeat.md`,
    },
    install: {
      skills: "npx skills add Shoberman2/token-comp --skill aitokenmaxxing",
      claudeCode: "claude plugin install aitokenmaxxing --marketplace Shoberman2/token-comp",
    },
    api: {
      leaderboard: `${SITE_URL}/api/leaderboard?range=week`,
      profile: `${SITE_URL}/api/profile?handle=HANDLE`,
      stats: `${SITE_URL}/api/stats`,
    },
    repository: "https://github.com/Shoberman2/token-comp",
  };
}
