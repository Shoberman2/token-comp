// Every tool the command reads. Each source exports:
//   id      short lowercase id, used as the session prefix
//   tool    the name shown in stats and on synced posts (must be on the site's list of tools,
//           otherwise the site files its tokens under "Other")
//   where() the folders or files it reads that exist on this computer
//   read(onEvent, ctx) reads everything and calls onEvent once per model call (or per turn when
//           the tool only records turns); returns how many files it read. ctx.onLimits(tool, ts,
//           data) reports plan limits when a tool records them.
//
// An event:
//   { tool, ts (ms), model (the tool's raw id), input (uncached input), output (including
//     reasoning), cacheRead, cacheWrite, cacheWrite1h, reasoning (part of output), fast,
//     session (unique, prefixed with the id), project (folder name, never sent), sidechain,
//     cost? (USD, only when the tool records its own cost) }
// total tokens = input + output + cacheRead + cacheWrite.

import claude from "./claude.mjs";
import codex from "./codex.mjs";
import grok from "./grok.mjs";
import gemini from "./gemini.mjs";
import opencode from "./opencode.mjs";
import copilot from "./copilot.mjs";
import amp from "./amp.mjs";
import cline from "./cline.mjs";
import roocode from "./roocode.mjs";
import kilocode from "./kilocode.mjs";
import qwen from "./qwen.mjs";
import kimi from "./kimi.mjs";
import openclaw from "./openclaw.mjs";
import pi from "./pi.mjs";
import goose from "./goose.mjs";
import kiro from "./kiro.mjs";
import antigravity from "./antigravity.mjs";
import augment from "./augment.mjs";
import codebuddy from "./codebuddy.mjs";
import codebuff from "./codebuff.mjs";
import devin from "./devin.mjs";
import iflow from "./iflow.mjs";
import junie from "./junie.mjs";
import muse from "./muse.mjs";
import qoder from "./qoder.mjs";

export const SOURCES = [claude, codex, grok,
  gemini, opencode, copilot, amp, cline, roocode, kilocode, qwen, kimi, openclaw, pi, goose, kiro,
  antigravity, augment, codebuddy, codebuff, devin, iflow, junie, muse, qoder,
];
