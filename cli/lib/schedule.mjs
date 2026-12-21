// npx's cache is disposable. A scheduled sync needs its own copy of this exact CLI,
// without a shell, package updates, a bearer token in the job or a resident process.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const label = "co.aitokenmaxxing.daily";
const root = fileURLToPath(new URL("../", import.meta.url));
const xml = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const paths = [
  "XDG_CONFIG_HOME",
  "XDG_CACHE_HOME",
  "XDG_DATA_HOME",
  "AITOKENMAXXING_HOME",
  "CLAUDE_CONFIG_DIR",
  "CODEX_HOME",
  "GEMINI_CLI_HOME",
  "CODEBUFF_DATA_DIR",
  "PI_CODING_AGENT_DIR",
  "COPILOT_HOME",
  "CLINE_DATA_DIR",
  "CLINE_DIR",
  "CLINE_SESSION_DATA_DIR",
  "IFLOW_HOME",
  "OPENCLAW_STATE_DIR",
  "OPENCLAW_HOME",
  "KIMI_SHARE_DIR",
  "KIMI_CODE_HOME",
  "QWEN_RUNTIME_DIR",
  "QWEN_HOME",
  "OPENCODE_DB",
  "QODER_CONFIG_DIR",
  "QODERCN_CONFIG_DIR",
  "GOOSE_PATH_ROOT",
];

// Homebrew resolves process.execPath into a versioned Cellar that upgrades
// remove. Use a stable alias only when it names this very same executable.
export function nodePath(executable = process.execPath) {
  const match = executable.match(/^(.+)\/Cellar\/(node(?:@\d+)?)\/[^/]+\/bin\/node$/);
  if (match) {
    const [, prefix, formula] = match;
    for (const candidate of [path.join(prefix, "bin/node"), path.join(prefix, "opt", formula, "bin/node")]) {
      try {
        if (fs.realpathSync(candidate) === fs.realpathSync(executable)) return candidate;
      } catch {}
    }
  }
  return executable;
}

export function dailyJob(configDir, site, { platform = process.platform, run = spawnSync } = {}) {
  const supported = platform === "darwin";
  const domain = supported ? "gui/" + (process.getuid?.() ?? 0) : "";
  const target = domain + "/" + label;
  const file = path.join(os.homedir(), "Library", "LaunchAgents", label + ".plist");
  const runner = path.join(configDir, "runner");
  const cli = path.join(runner, "bin", "aitokenmaxxing.mjs");
  const ctl = (...args) => run("/bin/launchctl", args, { stdio: "ignore", timeout: 15_000 }).status === 0;
  const loaded = () => supported && ctl("print", target);

  function stop() {
    if (!supported) return;
    if (loaded() && !ctl("bootout", target)) throw new Error("Could not unload the daily job. Retry posting ask.");
    fs.rmSync(file, { force: true });
  }

  function install() {
    if (!supported)
      throw new Error("Daily scheduling requires a Mac. Use a daily agent heartbeat on this computer.");
    const node = nodePath();
    const env = { AITOKENMAXXING_URL: site };
    for (const key of paths) if (process.env[key]) env[key] = process.env[key];
    const entries = Object.entries(env).map(([k, v]) => "<key>" + k + "</key><string>" + xml(v) + "</string>");
    const plist = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key><array>
    <string>${xml(node)}</string><string>${xml(cli)}</string><string>scheduled-sync</string>
  </array>
  <key>EnvironmentVariables</key><dict>${entries.join("")}</dict>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>21</integer><key>Minute</key><integer>0</integer></dict>
</dict></plist>\n`;
    stop();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.mkdirSync(runner, { recursive: true, mode: 0o700 });
    for (const dir of ["lib", "bin"]) {
      fs.cpSync(path.join(root, dir), path.join(runner, dir), { recursive: true });
    }
    try {
      fs.writeFileSync(file, plist, { flag: "wx", mode: 0o600 });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      throw new Error("Another aitokenmaxxing command is setting up the 9 PM schedule. Try again.");
    }
    if (!ctl("bootstrap", domain, file) || !loaded()) {
      stop();
      throw new Error("Could not schedule daily sync. Check Login Items on this Mac and retry.");
    }
    return node;
  }

  function confirm(question) {
    // Pass variable text as an argument, never executable AppleScript.
    const script =
      'on run argv\nreturn button returned of (display dialog (item 1 of argv) with title "aitokenmaxxing" buttons {"Not now", "Post once"} default button "Not now" giving up after 300)\nend run';
    const result = run("/usr/bin/osascript", ["-e", script, question], { encoding: "utf8", timeout: 310_000 });
    return result.status === 0 && result.stdout.trim() === "Post once";
  }

  return {
    supported,
    install,
    stop,
    confirm,
    active: (node = process.execPath) => {
      try {
        fs.accessSync(node, fs.constants.X_OK);
        return fs.existsSync(file) && fs.existsSync(cli) && loaded();
      } catch {
        return false;
      }
    },
  };
}
