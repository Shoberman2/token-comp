#!/usr/bin/env node
// aitokenmaxxing: how many tokens you burn across your AI coding tools (Claude Code, Codex and
// the others in lib/sources), read from the logs those tools keep on this computer. `sync` posts
// daily totals (never prompts, code or file names) to www.aitokenmaxxing.co. No dependencies.

import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dailyJob } from "../lib/schedule.mjs";
import { SOURCES } from "../lib/sources/index.mjs";

const VERSION = "0.4.0";
const CLIENT = `aitokenmaxxing/${VERSION}`;
const SITE = (process.env.AITOKENMAXXING_URL || "https://www.aitokenmaxxing.co").replace(/\/+$/, "");
const PRICES_URL = "https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json";
const HOME = os.homedir();
const CONFIG_DIR = path.join(process.env.XDG_CONFIG_HOME || path.join(HOME, ".config"), "aitokenmaxxing");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");
const job = dailyJob(CONFIG_DIR, SITE);
const RECEIPT_FILE = path.join(CONFIG_DIR, "last-run.json");
const DEVICE_FILE = path.join(CONFIG_DIR, "device.json");
// A connection started with `login --start` and not finished yet.
const LOCK_FILE = CONFIG_FILE + ".lock";
const LOGIN_FILE = path.join(CONFIG_DIR, "login.json");
const LOGIN_TTL_MS = 60 * 60_000;
// The one-time code in the command that aitokenmaxxing.co/connect shows.
const PAIR_CODE = /^[0-9A-Z]{5}-[0-9A-Z]{5}$/i;
const CACHE_DIR = path.join(process.env.XDG_CACHE_HOME || path.join(HOME, ".cache"), "aitokenmaxxing");
const PRICES_FILE = path.join(CACHE_DIR, "prices-v2.json");
const DAY_MS = 86_400_000;

// ---------------------------------------------------------------------------------------------
// Terminal output

const useColor = process.stdout.isTTY && !process.env.NO_COLOR && process.env.TERM !== "dumb";
const paint = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const bold = paint("1");
const dim = paint("2");
const fire = paint("38;5;208");
const out = (s = "") => process.stdout.write(`${s}\n`);
const err = (s = "") => process.stderr.write(`${s}\n`);

function compact(n) {
  const v = Math.abs(n);
  const fmt = (x, unit) => {
    const text = Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2);
    return (text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text) + unit;
  };
  if (v >= 1e12) return fmt(n / 1e12, "T");
  if (v >= 1e9) return fmt(n / 1e9, "B");
  if (v >= 1e6) return fmt(n / 1e6, "M");
  if (v >= 1e3) return fmt(n / 1e3, "K");
  return String(Math.round(n));
}

function usd(n) {
  if (n == null) return "n/a";
  if (n >= 1000) return `$${Math.round(n).toLocaleString("en-US")}`;
  return `$${n.toFixed(2)}`;
}

function pct(part, whole) {
  if (!whole) return "0%";
  const p = (part / whole) * 100;
  if (p > 0 && p < 0.1) return "<0.1%";
  return `${p >= 10 || p === 0 ? Math.round(p) : p.toFixed(1)}%`;
}

function sparkline(values) {
  const bars = "▁▂▃▄▅▆▇█";
  const max = Math.max(...values, 0);
  return values.map((v) => (v <= 0 ? dim("·") : fire(bars[Math.min(7, Math.floor((v / max) * 7.999))]))).join("");
}

function pad(s, n) {
  const visible = String(s).replace(/\x1b\[[0-9;]*m/g, "");
  return visible.length >= n ? String(s) : String(s) + " ".repeat(n - visible.length);
}

function lpad(s, n) {
  const visible = String(s).replace(/\x1b\[[0-9;]*m/g, "");
  return visible.length >= n ? String(s) : " ".repeat(n - visible.length) + String(s);
}

// The local calendar day `back` days before `now` (stepping by date, not by 24 hours, so
// daylight-saving changes never skip or repeat a day).
export function daysBack(now, back) {
  const d = new Date(now);
  return localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back, 12).getTime());
}

function localDay(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dayLabel(day) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

function hourLabel(h) {
  return new Date(2000, 0, 1, h).toLocaleTimeString("en-US", { hour: "numeric" });
}

function duration(ms) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}

// ---------------------------------------------------------------------------------------------
// Prices (LiteLLM's public table, the same one ccusage uses), cached for a day

// LiteLLM's table slimmed to [input, output, cache read, cache write, 1h cache write, fast multiplier]
// per model, keyed by the lowercase model name.
export function slimPrices(table) {
  const slim = {};
  const rate = (e) => {
    if (typeof e !== "object" || !e) return null;
    const i = e.input_cost_per_token;
    const o = e.output_cost_per_token;
    if (typeof i !== "number" || typeof o !== "number") return null;
    const fast = e.provider_specific_entry && typeof e.provider_specific_entry.fast === "number" ? e.provider_specific_entry.fast : 1;
    return [
      i,
      o,
      typeof e.cache_read_input_token_cost === "number" ? e.cache_read_input_token_cost : i,
      typeof e.cache_creation_input_token_cost === "number" ? e.cache_creation_input_token_cost : i,
      typeof e.cache_creation_input_token_cost_above_1hr === "number" ? e.cache_creation_input_token_cost_above_1hr : null,
      fast,
    ];
  };
  // The model maker's own entry first; a provider-prefixed one ("xai/grok-4") only fills a gap,
  // preferring the maker's API over resellers.
  const RESELLERS = /^(openrouter|together_ai|fireworks_ai|deepinfra|bedrock|azure|azure_ai|vertex_ai|sagemaker|replicate|anyscale|groq|cerebras|ollama|perplexity|github_copilot|nscale|novita|hyperbolic|lambda_ai|nebius|featherless_ai|sambanova|watsonx|oci|snowflake|databricks|cloudflare|llamagate|heroku|gradient_ai|wandb|ovhcloud|v0|vercel_ai_gateway)\//;
  const entries = Object.entries(table).map(([name, e]) => [name.toLowerCase(), e]);
  for (const [name, e] of entries) {
    if (name.includes("/")) continue;
    const r = rate(e);
    if (r) slim[name] = r;
  }
  for (const pass of [0, 1]) {
    for (const [name, e] of entries) {
      if (!name.includes("/") || RESELLERS.test(name) !== (pass === 1)) continue;
      const base = name.slice(name.lastIndexOf("/") + 1);
      if (slim[base]) continue;
      const r = rate(e);
      if (r) slim[base] = r;
    }
  }
  return slim;
}

async function loadPrices(localOnly) {
  try {
    if (localOnly || Date.now() - fs.statSync(PRICES_FILE).mtimeMs < DAY_MS) {
      return JSON.parse(fs.readFileSync(PRICES_FILE, "utf8"));
    }
  } catch {}
  if (localOnly) return null;
  try {
    const res = await fetch(PRICES_URL, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(String(res.status));
    const slim = slimPrices(await res.json());
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(PRICES_FILE, JSON.stringify(slim));
    return slim;
  } catch {
    try {
      return JSON.parse(fs.readFileSync(PRICES_FILE, "utf8"));
    } catch {
      return null;
    }
  }
}

export function makePricer(prices) {
  const memo = new Map();
  const rateFor = (model) => {
    if (memo.has(model)) return memo.get(model);
    const m = model.toLowerCase().replace(/^[a-z-]+\//, "");
    const tries = [m, m.replace(/-\d{8}$/, ""), m.replace(/-\d{4}-\d{2}-\d{2}$/, ""), m.replace(/\[.*\]$/, "")];
    const rate = prices ? tries.map((t) => prices[t]).find(Boolean) || null : null;
    memo.set(model, rate);
    return rate;
  };
  return (ev) => {
    // A tool that records what the call cost (Grok Build does) is trusted over the price list.
    if (typeof ev.cost === "number" && Number.isFinite(ev.cost) && ev.cost >= 0) return ev.cost;
    const r = rateFor(ev.model);
    if (!r) return null;
    const [i, o, cr, cw, cw1h, fast] = r;
    const write5m = ev.cacheWrite - ev.cacheWrite1h;
    const cost =
      ev.input * i + ev.output * o + ev.cacheRead * cr + write5m * cw + ev.cacheWrite1h * (cw1h ?? cw);
    return ev.fast ? cost * fast : cost;
  };
}

// ---------------------------------------------------------------------------------------------
// Turning events into stats

export function displayModel(id) {
  const m = String(id).toLowerCase().replace(/^[a-z-]+\//, "").replace(/-\d{8}$/, "");
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  let r;
  if ((r = m.match(/^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-|$)/))) return `Claude ${cap(r[1])} ${r[2]}${r[3] ? `.${r[3]}` : ""}`;
  if ((r = m.match(/^claude-(\d+)(?:-(\d))?-([a-z]+)/))) return `Claude ${cap(r[3])} ${r[1]}${r[2] ? `.${r[2]}` : ""}`;
  if ((r = m.match(/^gpt-(\d+(?:\.\d+)?)(?:-([a-z]+))?/))) return `GPT-${r[1]}${r[2] ? ` ${r[2] === "mini" || r[2] === "nano" ? r[2] : cap(r[2])}` : ""}`;
  if ((r = m.match(/^grok-(\d+(?:\.\d+)?)/))) return `Grok ${r[1]}`;
  if ((r = m.match(/^gemini-(\d+(?:\.\d+)?)-([a-z]+)/))) return `Gemini ${r[1]} ${cap(r[2])}`;
  if ((r = m.match(/^qwen-?(\d+(?:\.\d+)?)(?:-(max))?$/))) return `Qwen ${r[1]}${r[2] ? " Max" : ""}`;
  if ((r = m.match(/^kimi-k(\d+(?:\.\d+)?)(?:-(pro))?$/))) return `Kimi K${r[1]}${r[2] ? " Pro" : ""}`;
  if ((r = m.match(/^deepseek-([vr])(\d+(?:\.\d+)?)$/))) return `DeepSeek ${r[1].toUpperCase()}${r[2]}`;
  if ((r = m.match(/^mistral-large(?:-(\d))?$/))) return `Mistral Large${r[1] ? ` ${r[1]}` : ""}`;
  return String(id);
}

function emptyTotals() {
  return { tokens: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, cost: 0, unpriced: 0, calls: 0 };
}

function add(t, ev, cost) {
  const tokens = ev.input + ev.output + ev.cacheRead + ev.cacheWrite;
  t.tokens += tokens;
  t.input += ev.input;
  t.output += ev.output;
  t.cacheRead += ev.cacheRead;
  t.cacheWrite += ev.cacheWrite;
  t.reasoning += ev.reasoning;
  t.calls += 1;
  if (cost == null) t.unpriced += tokens;
  else t.cost += cost;
  return tokens;
}

export function aggregate(events, priceOf, now = Date.now()) {
  const all = emptyTotals();
  const byDay = new Map(); // day -> { totals, tools: Map, models: Map, sessions: Set, last }
  const byHour = new Array(24).fill(0);
  const byWeekday = new Array(7).fill(0);
  const sessions = new Map();
  const projects = new Map();
  const toolsAll = new Map();
  let sidechain = 0;
  let claudeTokens = 0;
  let first = Infinity;

  for (const ev of events) {
    const cost = priceOf(ev);
    const tokens = add(all, ev, cost);
    const day = localDay(ev.ts);
    let d = byDay.get(day);
    if (!d) {
      d = { totals: emptyTotals(), tools: new Map(), models: new Map(), sessions: new Set(), last: 0 };
      byDay.set(day, d);
    }
    add(d.totals, ev, cost);
    d.tools.set(ev.tool, (d.tools.get(ev.tool) || 0) + tokens);
    const name = displayModel(ev.model);
    const m = d.models.get(name) || { tokens: 0, cost: 0 };
    m.tokens += tokens;
    m.cost += cost || 0;
    d.models.set(name, m);
    d.sessions.add(ev.session);
    d.last = Math.max(d.last, ev.ts);

    const at = new Date(ev.ts);
    byHour[at.getHours()] += tokens;
    byWeekday[at.getDay()] += tokens;
    first = Math.min(first, ev.ts);

    const s = sessions.get(ev.session) || { tool: ev.tool, project: ev.project, start: ev.ts, end: ev.ts, tokens: 0 };
    s.tokens += tokens;
    s.start = Math.min(s.start, ev.ts);
    s.end = Math.max(s.end, ev.ts);
    if (!s.project && ev.project) s.project = ev.project;
    sessions.set(ev.session, s);

    if (ev.project) projects.set(ev.project, (projects.get(ev.project) || 0) + tokens);
    toolsAll.set(ev.tool, (toolsAll.get(ev.tool) || 0) + tokens);
    if (ev.tool === "Claude Code") {
      claudeTokens += tokens;
      if (ev.sidechain) sidechain += tokens;
    }
  }

  const today = localDay(now);
  const windowTotals = (days) => {
    const t = emptyTotals();
    const models = new Map();
    const tools = new Map();
    for (let i = 0; i < days; i++) {
      const d = byDay.get(daysBack(now, i));
      if (!d) continue;
      for (const k of Object.keys(t)) t[k] += d.totals[k];
      for (const [n, v] of d.models) {
        const m = models.get(n) || { tokens: 0, cost: 0 };
        m.tokens += v.tokens;
        m.cost += v.cost;
        models.set(n, m);
      }
      for (const [n, v] of d.tools) tools.set(n, (tools.get(n) || 0) + v);
    }
    return { totals: t, models, tools };
  };

  // Streaks of days in a row with any usage.
  const days = [...byDay.keys()].sort();
  let longest = 0;
  let run = 0;
  let prev = null;
  for (const day of days) {
    const cur = new Date(`${day}T12:00:00`);
    run = prev && Math.round((cur - prev) / DAY_MS) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = cur;
  }
  let current = 0;
  for (let i = byDay.has(today) ? 0 : 1; byDay.has(daysBack(now, i)); i++) current++;

  let bestDay = null;
  for (const [day, d] of byDay) if (!bestDay || d.totals.tokens > bestDay.tokens) bestDay = { day, tokens: d.totals.tokens, cost: d.totals.cost };
  let bestSession = null;
  for (const s of sessions.values()) if (!bestSession || s.tokens > bestSession.tokens) bestSession = s;
  const topProject = [...projects.entries()].sort((a, b) => b[1] - a[1])[0] || null;
  const peakHour = byHour.indexOf(Math.max(...byHour));
  const night = byHour.slice(0, 5).reduce((a, b) => a + b, 0);
  const weekend = byWeekday[0] + byWeekday[6];

  return {
    all,
    first: Number.isFinite(first) ? first : null,
    byDay,
    today: windowTotals(1),
    week: windowTotals(7),
    month: windowTotals(30),
    toolsAll,
    spark: Array.from({ length: 30 }, (_, i) => byDay.get(daysBack(now, 29 - i))?.totals.tokens || 0),
    streak: { current, longest },
    bestDay,
    bestSession,
    sessions: sessions.size,
    projects: projects.size,
    topProject,
    peakHour,
    nightShare: all.tokens ? night / all.tokens : 0,
    weekendShare: all.tokens ? weekend / all.tokens : 0,
    sidechainShare: claudeTokens ? sidechain / claudeTokens : 0,
  };
}

// ---------------------------------------------------------------------------------------------
// Commands

// The first read of large logs can take minutes, so say on stderr how far it is: a line that keeps
// updating at a terminal, one plain line otherwise (scripts and AI agents).
function readingProgress() {
  const live = process.stderr.isTTY && process.stdin.isTTY && process.env.TERM !== "dumb";
  let next = performance.now() + (live ? 300 : 3000); // a quick run shows nothing
  let shown = false;
  const size = (bytes) => (bytes < 1e9 ? `${Math.ceil(bytes / 1e6)} MB` : `${(bytes / 1e9).toFixed(1)} GB`);
  return {
    update(tool, done, total) {
      const now = performance.now();
      if (now < next) return;
      next = live ? now + 100 : Infinity;
      shown = true;
      if (live) process.stderr.write(`\r\x1b[2K${dim(`${tool} logs: ${size(done)} of ${size(total)} read`)}`);
      else err(dim(`Still reading: ${size(total - done)} of ${tool} logs to go. The next run only reads what is new.`));
    },
    clear() {
      if (live && shown) process.stderr.write("\r\x1b[2K");
    },
  };
}

async function collect({ localOnly = false } = {}) {
  const events = [];
  let limits = null;
  const started = Date.now();
  const read = [];
  // Prices load while the logs are read.
  const pricesPromise = loadPrices(localOnly);
  const progress = readingProgress();
  for (const source of SOURCES) {
    try {
      const files = await source.read((ev) => events.push(ev), {
        cacheDir: CACHE_DIR,
        onProgress: progress.update,
        onLimits: (tool, ts, rl) => {
          if (tool === "Codex" && (!limits || ts > limits.ts)) limits = { ts, rl };
        },
      });
      if (files) read.push({ tool: source.tool, files });
    } catch (e) {
      // One tool's unreadable files never hide the others.
      if (process.env.AITOKENMAXXING_DEBUG) err(dim(`${source.tool}: ${e instanceof Error ? e.message : e}`));
    }
  }
  progress.clear();
  const prices = await pricesPromise;
  const stats = aggregate(events, makePricer(prices));
  return { stats, events, limits, prices: Boolean(prices), read, ms: Date.now() - started };
}

function windowName(minutes) {
  if (minutes === 300) return "5-hour";
  if (minutes === 10080) return "Weekly";
  if (minutes % 1440 === 0) return `${minutes / 1440}-day`;
  if (minutes % 60 === 0) return `${minutes / 60}-hour`;
  return `${minutes}-minute`;
}

function printReport({ stats: s, limits, prices, read }) {
  if (!s.all.tokens) {
    out(bold("No AI coding tool usage found on this computer."));
    out(dim(`It reads the logs of ${SOURCES.map((x) => x.tool).join(", ")}.`));
    return;
  }
  const costCell = (t) => (prices ? (t.unpriced && !t.cost ? "n/a" : usd(t.cost)) : "n/a");

  out();
  out(`${fire(bold("aitokenmaxxing"))}  ${dim(`your usage on this computer · ${read.reduce((a, r) => a + r.files, 0).toLocaleString("en-US")} logs from ${read.length} tool${read.length === 1 ? "" : "s"}`)}`);
  out();
  const rows = [
    ["Today", s.today.totals],
    ["Last 7 days", s.week.totals],
    ["Last 30 days", s.month.totals],
    [`All time ${dim(`(since ${new Date(s.first).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })})`)}`, s.all],
  ];
  for (const [label, t] of rows) out(`  ${pad(label, 34)}${lpad(bold(compact(t.tokens)), 9)} tokens  ${lpad(costCell(t), 10)}`);
  out(`  ${pad(dim("Each day, last 30"), 34)}${sparkline(s.spark)}`);

  out();
  out(bold("  Last 30 days by tool"));
  const toolRows = [...s.month.tools.entries()].sort((a, b) => b[1] - a[1]);
  if (!toolRows.length) out(dim("  Nothing in the last 30 days."));
  for (const [name, tokens] of toolRows) out(`  ${pad(name, 34)}${lpad(compact(tokens), 9)}  ${dim(pct(tokens, s.month.totals.tokens))}`);

  const models = [...s.month.models.entries()].sort((a, b) => b[1].tokens - a[1].tokens).slice(0, 5);
  if (models.length) {
    out();
    out(bold("  Last 30 days by model"));
    for (const [name, m] of models) out(`  ${pad(name, 34)}${lpad(compact(m.tokens), 9)}  ${lpad(prices && m.cost ? usd(m.cost) : "n/a", 10)}`);
  }

  out();
  out(bold("  Only your logs know"));
  const facts = [];
  const all = s.all;
  const readTotal = all.input + all.cacheRead + all.cacheWrite;
  facts.push(`${bold(pct(all.cacheRead, readTotal))} of everything the models read came from cache`);
  if (all.output) facts.push(`They read ${bold(Math.round(readTotal / all.output).toLocaleString("en-US"))} tokens for every token they wrote`);
  if (all.reasoning) facts.push(`${bold(pct(all.reasoning, all.output))} of what they wrote was thinking`);
  if (s.sidechainShare >= 0.005) facts.push(`Subagents burned ${bold(pct(s.sidechainShare, 1))} of your Claude Code tokens`);
  if (s.bestDay) facts.push(`Biggest day: ${bold(compact(s.bestDay.tokens))} on ${dayLabel(s.bestDay.day)}${prices ? ` (${usd(s.bestDay.cost)} at API prices)` : ""}`);
  if (s.bestSession) {
    const where = s.bestSession.project ? ` in ${s.bestSession.project}` : "";
    facts.push(`Biggest session: ${bold(compact(s.bestSession.tokens))} over ${duration(s.bestSession.end - s.bestSession.start)} in ${s.bestSession.tool}${where}`);
  }
  facts.push(`Streak: ${bold(`${s.streak.current} day${s.streak.current === 1 ? "" : "s"}`)} now, ${s.streak.longest} at most`);
  facts.push(`You burn the most around ${bold(hourLabel(s.peakHour))}. ${pct(s.nightShare, 1)} of tokens went out between midnight and 5 AM`);
  facts.push(`${pct(s.weekendShare, 1)} on weekends, across ${s.sessions.toLocaleString("en-US")} sessions in ${s.projects.toLocaleString("en-US")} projects`);
  if (s.topProject) facts.push(`Hungriest project: ${bold(s.topProject[0])} with ${compact(s.topProject[1])}`);
  facts.push(`All time is about ${bold(Math.max(1, Math.round(all.tokens / 780_000)).toLocaleString("en-US"))} copies of War and Peace`);
  for (const f of facts) out(`  ${f}`);

  if (limits?.rl) {
    const windows = [limits.rl.primary, limits.rl.secondary].filter((w) => w && typeof w.used_percent === "number");
    if (windows.length) {
      out();
      out(bold("  Codex limits") + dim(` as of ${new Date(limits.ts).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })}`));
      for (const w of windows) {
        const resets = w.resets_at ? `, resets ${new Date(w.resets_at * 1000).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })}` : "";
        out(`  ${pad(`${windowName(w.window_minutes)} limit`, 34)}${bold(`${Math.round(w.used_percent)}% used`)}${dim(resets)}`);
      }
    }
  }

  out();
  out(dim(`  Costs are at standard API prices${prices ? "" : " (price list unavailable offline)"}. Your usage stayed on this computer.`));
  out(`  Post your real daily totals: ${fire("npx aitokenmaxxing@latest sync")}`);
  out();
}

function jsonReport({ stats: s, limits }) {
  const win = (w) => ({
    ...w.totals,
    tools: Object.fromEntries(w.tools),
    models: Object.fromEntries(w.models),
  });
  return {
    today: win(s.today),
    last7Days: win(s.week),
    last30Days: win(s.month),
    allTime: { ...s.all, since: s.first ? new Date(s.first).toISOString() : null, tools: Object.fromEntries(s.toolsAll) },
    daily: Object.fromEntries([...s.byDay.entries()].sort().map(([d, v]) => [d, { ...v.totals, tools: Object.fromEntries(v.tools) }])),
    streak: s.streak,
    bestDay: s.bestDay,
    bestSession: s.bestSession,
    peakHour: s.peakHour,
    nightShare: s.nightShare,
    weekendShare: s.weekendShare,
    subagentShare: s.sidechainShare,
    sessions: s.sessions,
    projects: s.projects,
    codexLimits: limits ? { asOf: new Date(limits.ts).toISOString(), ...limits.rl } : null,
  };
}

// A random id for this computer, kept across logins so its totals replace rather than add to
// what it synced before. Other computers on the same account add their own.
function deviceId() {
  try {
    const saved = JSON.parse(fs.readFileSync(DEVICE_FILE, "utf8"));
    if (typeof saved.id === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(saved.id)) return saved.id;
  } catch {}
  const id = crypto.randomBytes(16).toString("base64url");
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(DEVICE_FILE, JSON.stringify({ id }), { mode: 0o600 });
  return id;
}

function readConfig() {
  try {
    const c = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
    return c && typeof c.token === "string" && c.site === SITE ? c : null;
  } catch {
    return null;
  }
}

function writeConfig(c) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  const temp = CONFIG_FILE + "." + crypto.randomUUID();
  try {
    fs.writeFileSync(temp, JSON.stringify(c, null, 2), { mode: 0o600, flag: "wx" });
    fs.renameSync(temp, CONFIG_FILE);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

// Commands can overlap: a sync still uploading, a job installing, a logout waiting for the server.
// Each change to the saved settings re-reads them, checks them and writes them as one step, so
// nothing is ever written back over a newer choice. The lock is held only for that step, never
// while waiting for the network or launchctl.
function changeConfig(change) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  const owner = `${process.pid}-${crypto.randomUUID()}`;
  const ready = `${LOCK_FILE}.${owner}.new`;
  const deadline = Date.now() + 5000;
  try {
    fs.writeFileSync(ready, owner, { flag: "wx", mode: 0o600 });
    while (!takeLock(ready)) {
      if (Date.now() > deadline)
        throw new Error(`Another aitokenmaxxing command is changing these settings. Try again. If this keeps happening, delete ${LOCK_FILE}`);
      clearEndedLock();
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  } finally {
    fs.rmSync(ready, { force: true });
  }
  try {
    return change(readConfig());
  } finally {
    fs.rmSync(LOCK_FILE, { force: true });
  }
}

// Linking a finished file means the lock always names its owner, even if this command is killed.
function takeLock(ready) {
  try {
    fs.linkSync(ready, LOCK_FILE);
    return true;
  } catch (error) {
    if (error.code === "EEXIST") return false;
  }
  // Some disks have no hard links.
  try {
    fs.copyFileSync(ready, LOCK_FILE, fs.constants.COPYFILE_EXCL);
    return true;
  } catch (error) {
    // Windows reports EPERM while another command's lock is being deleted.
    if (error.code === "EEXIST" || (error.code === "EPERM" && process.platform === "win32")) return false;
    throw error;
  }
}

// A command killed inside that step leaves its lock behind. Only the one process that claims an
// ended owner's lock may delete it, so a lock taken since is never deleted by mistake.
function clearEndedLock() {
  const read = () => { try { return fs.readFileSync(LOCK_FILE, "utf8"); } catch { return ""; } };
  const owner = read();
  const pid = Number(owner.match(/^(\d+)-[\w-]+$/)?.[1]);
  if (!pid) return;
  try {
    process.kill(pid, 0);
    return;
  } catch (error) {
    if (error.code !== "ESRCH") return;
  }
  const claim = `${LOCK_FILE}.${owner}`;
  try { fs.writeFileSync(claim, "", { flag: "wx", mode: 0o600 }); } catch { return; }
  try {
    if (read() === owner) fs.rmSync(LOCK_FILE, { force: true });
  } finally {
    fs.rmSync(claim, { force: true });
  }
}

function sameChoice(a, b) {
  return a?.token === b.token && a.choiceId === b.choiceId && a.posting === b.posting && a.scheduleId === b.scheduleId;
}

function postingRule(config) {
  return config?.posting === "daily" ? "daily" : "ask";
}

function lastRun(config) {
  // Scheduled bookkeeping must never overwrite a newer opt-out or login.
  try {
    const result = JSON.parse(fs.readFileSync(RECEIPT_FILE, "utf8"));
    if (config.scheduleId && config.scheduleId === result.scheduleId) return result.run;
  } catch {}
  return null;
}

function postingStatus(config) {
  const rule = postingRule(config);
  const status = { postingRule: rule };
  if (config.schedule || rule === "daily") {
    status.schedule = config.schedule && job.active(config.scheduleNode) ? config.schedule : "inactive";
    status.lastRun = lastRun(config);
    if (config.schedule && status.schedule === "inactive") status.repair = config.schedule;
  }
  return status;
}

// `config` is what the person chose against. Turning posting on fails if that has changed since;
// turning it off always goes through for the same connection.
function setPostingRule(config, rule) {
  if (!["ask", "daily", "remind"].includes(rule)) throw new Error("The posting rule must be ask, remind or daily.");
  if (rule === "remind" && !job.supported) throw new Error("Daily reminders are available on macOS.");
  const changed = "Connection or posting choice changed.";
  // A new id per choice lets a setup or upload already under way notice it, even ask over ask.
  const choiceId = crypto.randomUUID();
  // Revoke consent first. A stale job cannot upload even if launchctl fails to unload it.
  const { asking, scheduled } = changeConfig((latest) => {
    if (rule === "ask" ? latest?.token !== config.token : !sameChoice(latest, config)) throw new Error(changed);
    const { schedule, since, scheduleId, scheduleNode, ...base } = latest;
    const asking = { ...base, posting: "ask", choiceId };
    writeConfig(asking);
    return { asking, scheduled: Boolean(schedule) };
  });
  // launchctl takes a moment, so report what is saved by then. A newer schedule keeps its job.
  const saved = () => readConfig() ?? asking;
  if (rule === "ask") {
    if ((scheduled || job.active()) && !saved().schedule) job.stop();
    return postingStatus(saved());
  }
  try {
    const schedule = job.supported
      ? { scheduleNode: job.install(), scheduleId: crypto.randomUUID(), schedule: rule, since: localDay(Date.now()) }
      : {};
    changeConfig((latest) => {
      if (latest?.choiceId !== choiceId) throw new Error(changed);
      writeConfig({ ...latest, ...schedule, posting: rule === "daily" ? "daily" : "ask" });
    });
    return postingStatus(saved());
  } catch (error) {
    if (!readConfig()?.schedule) clearJob({ schedule: rule });
    throw error;
  }
}

function clearJob(config) {
  if (!config?.schedule) return;
  try { job.stop(); } catch (error) { err(error.message); }
}

// Forgets this connection here, unless a newer login has replaced it.
function forget(config) {
  clearJob(changeConfig((latest) => {
    if (latest?.token !== config.token) return null;
    fs.rmSync(CONFIG_FILE, { force: true });
    return latest;
  }));
}

function openBrowser(url) {
  if (process.env.BROWSER === "none") return;
  const [cmd, args] =
    process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", '""', url]] : ["xdg-open", [url]];
  try {
    const child = spawn(cmd, args, { stdio: "ignore", detached: true });
    child.on("error", () => {});
    child.unref();
  } catch {}
}

async function api(method, pathname, token, body) {
  const res = await fetch(`${SITE}${pathname}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": CLIENT },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

// The line they typed, or null if they left without answering (Ctrl-C, Ctrl-D).
function askLine(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stderr });
    rl.once("close", () => resolve(null));
    rl.question(question, (answer) => {
      resolve(answer.trim());
      rl.close();
    });
  });
}

// Drops what was typed while the logs were being read, so an impatient Enter can't answer a
// question that wasn't on the screen yet. Raw mode, because a terminal otherwise holds back a line
// until its Enter, and a 2 typed early would come out later.
function dropTyped() {
  const { stdin } = process;
  if (!stdin.setRawMode) return;
  return new Promise((resolve) => {
    const drop = (typed) => {
      if (!typed.includes(3)) return; // Ctrl-C, which raw mode passes on as a key
      stdin.setRawMode(false);
      process.exit(130);
    };
    stdin.setRawMode(true);
    stdin.on("data", drop);
    setTimeout(() => {
      stdin.off("data", drop);
      stdin.pause();
      stdin.setRawMode(false);
      resolve();
    }, 100);
  });
}

const DONE_PAGE = `<!doctype html><meta charset="utf-8"><title>Connected</title>
<body style="font-family:-apple-system,system-ui,sans-serif;background:#09090b;color:#f4f1e8;display:grid;place-items:center;height:100vh;margin:0">
<div style="text-align:center"><h1 style="font-size:28px">Connected</h1><p style="color:#a7a7ad">Go back to your terminal. You can close this tab.</p></div>
<script>history.replaceState(null, "", "/connected")</script>`;

function computerName() {
  return os.hostname().replace(/\.(local|lan|home)$/i, "").slice(0, 40);
}

// The page hands back a one-time code; only this computer knows the verifier that turns it
// into a token, so a code caught on the way is useless.
function pkce() {
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

async function exchange(oneTimeCode, verifier, retry = "Run `npx aitokenmaxxing login` again.") {
  const code = String(oneTimeCode ?? "").trim();
  if (!/^btc_[0-9a-f]{32}$/.test(code)) throw new Error(`That code doesn't look right. ${retry}`);
  return redeem({ code, verifier });
}

// Trades a one-time code for this computer's token and saves the connection.
async function redeem(proof, extra = {}) {
  const res = await fetch(`${SITE}/api/sync/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": CLIENT },
    body: JSON.stringify(proof),
    signal: AbortSignal.timeout(30_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || typeof data.token !== "string") {
    throw Object.assign(new Error(data.error || `Could not connect (HTTP ${res.status}).`), { status: res.status });
  }
  const config = { site: SITE, token: data.token, handle: data.handle || null, connectedAt: new Date().toISOString(), ...extra };
  clearJob(changeConfig((previous) => {
    writeConfig(config);
    return previous;
  }));
  return config;
}

// `npx aitokenmaxxing XXXXX-XXXXX`: the command aitokenmaxxing.co/connect shows after signing up.
// Its code stands for the account, so there is no browser step. Posting is still asked.
async function connect(code, options) {
  const pairedWith = crypto.createHash("sha256").update(code.toUpperCase()).digest("base64url");
  const before = readConfig();
  let config = before;
  try {
    config = await redeem({ code, name: computerName() }, { pairedWith });
    err(`Connected as ${bold(`@${config.handle}`)}.`);
    if (before?.schedule || postingRule(before) === "daily") err("This is a new connection, so your daily schedule is off. Set it again below or with `posting`.");
  } catch (error) {
    // The same command again, from the terminal's history: the code is spent, the connection it made
    // isn't. Any other refused code stops here, or it would post to whoever is connected.
    if (error.status !== 401 || before?.pairedWith !== pairedWith) throw error;
    err(`This computer is already connected as ${bold(`@${before.handle}`)}.`);
  }
  return sync({ ...options, connected: config });
}

async function login({ code = false } = {}) {
  const name = computerName();
  const { verifier, challenge } = pkce();
  let oneTimeCode = "";

  if (code) {
    const url = `${SITE}/connect?challenge=${challenge}&name=${encodeURIComponent(name)}`;
    err(`Open this page, sign in, and approve this computer:\n  ${url}`);
    openBrowser(url);
    oneTimeCode = await askLine("Paste the code here: ");
  } else {
    const state = crypto.randomBytes(18).toString("base64url");
    oneTimeCode = await new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        const u = new URL(req.url || "/", "http://127.0.0.1");
        if (u.pathname !== "/callback" || u.searchParams.get("state") !== state) {
          res.writeHead(404).end();
          return;
        }
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(DONE_PAGE);
        clearTimeout(timer);
        server.close();
        resolve(u.searchParams.get("code") || "");
      });
      const timer = setTimeout(() => {
        server.close();
        reject(new Error("Timed out waiting for the browser. Run `npx aitokenmaxxing login --code` to paste a code instead."));
      }, 10 * 60_000);
      server.on("error", reject);
      server.listen(0, "127.0.0.1", () => {
        const { port } = server.address();
        const url = `${SITE}/connect?port=${port}&state=${state}&challenge=${challenge}&name=${encodeURIComponent(name)}`;
        err(`Opening your browser to connect this computer to aitokenmaxxing.`);
        err(dim(`If it doesn't open, visit:\n  ${url}`));
        err(dim(`On a server without a browser? Run: npx aitokenmaxxing login --code`));
        if (!process.stdin.isTTY) err(dim(`Running from an AI agent? Run: npx aitokenmaxxing login --start`));
        openBrowser(url);
      });
    });
  }

  const config = await exchange(oneTimeCode, verifier);
  err(`Connected as ${bold(`@${config.handle}`)}.`);
  return config;
}

// Connecting in two steps, for AI agents: `login --start` saves the verifier and prints the
// link, the person approves it and gets a code, and `login --finish <code>` trades that code.
// Nothing waits in between, so an agent never has to hold a command open for the click.
export function startLogin() {
  const { verifier, challenge } = pkce();
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(LOGIN_FILE, JSON.stringify({ site: SITE, verifier, startedAt: Date.now() }), { mode: 0o600 });
  fs.chmodSync(LOGIN_FILE, 0o600);
  return {
    url: `${SITE}/connect?challenge=${challenge}&name=${encodeURIComponent(computerName())}`,
    expiresInMinutes: LOGIN_TTL_MS / 60_000,
  };
}

export async function finishLogin(code) {
  let pending = null;
  try {
    pending = JSON.parse(fs.readFileSync(LOGIN_FILE, "utf8"));
  } catch {}
  if (!pending || pending.site !== SITE || typeof pending.verifier !== "string") {
    throw new Error("No connection was started on this computer. Run `npx aitokenmaxxing login --start` first.");
  }
  if (!(Date.now() - pending.startedAt < LOGIN_TTL_MS)) {
    fs.rmSync(LOGIN_FILE, { force: true });
    throw new Error("That link expired. Run `npx aitokenmaxxing login --start` for a new one.");
  }
  const config = await exchange(code, pending.verifier, "Copy it from the page again, or run `npx aitokenmaxxing login --start` for a new link.");
  fs.rmSync(LOGIN_FILE, { force: true });
  return config;
}

async function logout({ force = false } = {}) {
  const config = readConfig();
  if (!config) {
    out("This computer isn't connected.");
    return;
  }
  const res = await api("DELETE", "/api/sync", config.token).catch((e) => ({ ok: false, status: 0, data: { error: e.message } }));
  if (!res.ok && !force) {
    // Asking to leave ends scheduled posting even when the server can't be reached.
    // Read the settings again: a login or posting choice may have been saved during the request.
    const automatic = () => {
      const latest = readConfig();
      return latest?.token === config.token && Boolean(latest.schedule || postingRule(latest) === "daily");
    };
    const wasAutomatic = automatic();
    // Save the choice even over ask, so an upload already under way can't turn daily posting on.
    if (readConfig()?.token === config.token) try { setPostingRule(config, "ask"); } catch (error) { err(error.message); }
    // A job that failed to unload can't upload: only the saved consent counts.
    const posting = automatic()
      ? "Automatic posting is still on. To stop it, run `npx aitokenmaxxing@latest posting ask`. "
      : wasAutomatic ? "Automatic posting and reminders are off. " : "";
    throw new Error(
      `Could not reach aitokenmaxxing to disconnect (${res.data?.error || `HTTP ${res.status}`}). This computer is still connected. ` +
        posting + "Try again, or run `npx aitokenmaxxing logout --force` to forget it here only."
    );
  }
  forget(config);
  out(res.ok ? `Disconnected this computer from @${config.handle}.` : "Forgot the connection on this computer. It still works until revoked.");
}

function syncPayload(stats, days, now = Date.now(), since = "") {
  const payload = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = daysBack(now, i);
    if (day < since) continue;
    const d = stats.byDay.get(day);
    if (!d || !d.totals.tokens) continue;
    const read = d.totals.input + d.totals.cacheRead + d.totals.cacheWrite;
    payload.push({
      day,
      at: new Date(d.last).toISOString(),
      tools: [...d.tools.entries()].map(([name, tokens]) => ({ name, tokens })),
      models: [...d.models.entries()]
        .sort((a, b) => b[1].tokens - a[1].tokens)
        .slice(0, 6)
        .map(([name, m]) => ({ name, tokens: m.tokens, cost: Math.round(m.cost * 100) / 100 })),
      cacheShare: read ? d.totals.cacheRead / read : null,
      sessions: d.sessions.size,
    });
  }
  return payload;
}

function syncTokens(payload) {
  return payload.reduce((sum, d) => sum + d.tools.reduce((a, t) => a + t.tokens, 0), 0);
}

function noUsage(days) {
  return `No AI coding tool usage in the last ${days} days, so nothing to sync.`;
}

// Previews waiting for an answer in this MCP server, by id. Retain only the daily
// aggregates that could be posted, never raw events or project information.
const pendingPreviews = new Map();

async function previewSync(config, days) {
  const { stats } = await collect({ localOnly: true });
  const now = Date.now();
  const payload = syncPayload(stats, days, now);
  const result = preview(config, days, payload);
  if (!payload.length) return result;
  const previewId = crypto.randomBytes(6).toString("hex");
  pendingPreviews.set(previewId, { config, days, now, payload });
  if (pendingPreviews.size > 20) pendingPreviews.delete(pendingPreviews.keys().next().value);
  return { ...result, previewId };
}

function preview(config, days, payload) {
  if (!payload.length) {
    return { handle: config?.handle ?? null, profileUrl: null, days: 0, tokens: 0, postingRule: "ask", message: noUsage(days) };
  }
  const tokens = syncTokens(payload);
  const question = `Post ${payload.length} day${payload.length === 1 ? "" : "s"} of your AI coding usage (${compact(tokens)} tokens) to your public aitokenmaxxing profile and your friends' feeds?`;
  return {
    needsChoice: true,
    postingRule: "ask",
    preview: { days: payload.length, tokens, from: payload[0].day, to: payload[payload.length - 1].day },
    question,
    choices: [
      { label: "Post this time", post: "once" },
      { label: "Post every day without asking", post: "daily", description: job.supported ? "Schedule a 9 PM local job on this Mac." : "Needs a daily agent or script." },
      { label: "Not now", description: "Skip the upload and wait until tomorrow to ask again." },
    ],
  };
}

// An interactive approval covers the previewed events only, even across midnight.
// Reprice that snapshot once approved instead of rescanning a moving log.
async function pushSync(config, days, post, snapshot, scheduled = false) {
  const stats = snapshot?.events ? aggregate(snapshot.events, makePricer(await loadPrices(false))) : (await collect()).stats;
  let payload = syncPayload(stats, days, snapshot?.now, scheduled ? config.since : "");
  if (snapshot?.payload) {
    // Keep the approved values even when a new session or calendar day has
    // arrived. Only enrich identical rows with newly fetched price estimates.
    const usage = (day) => JSON.stringify(day, (key, value) => key === "cost" ? undefined : value);
    payload = snapshot.payload.map((day) => payload.find((row) => usage(row) === usage(day)) ?? day);
  }
  const current = readConfig();
  if (!sameChoice(current, config) || (scheduled && current.schedule !== config.schedule) ||
      (!post && postingRule(current) !== "daily")) {
    throw new Error("Connection or posting choice changed. Run sync again.");
  }
  let result = { handle: config.handle, profileUrl: null, days: 0, tokens: 0 };
  if (payload.length) {
    const res = await api("POST", "/api/sync", config.token, { client: CLIENT, device: deviceId(), days: payload });
    if (res.status === 401) {
      forget(config);
      throw new Error("This computer was disconnected. Run `npx aitokenmaxxing login`, then sync again.");
    }
    if (!res.ok) throw new Error(res.data.error || `Sync failed (HTTP ${res.status}).`);
    result = {
      handle: res.data.handle, profileUrl: res.data.profileUrl || null,
      days: res.data.burns?.length ?? payload.length, tokens: syncTokens(payload),
    };
  }
  if (post === "daily") {
    try {
      return { ...result, ...setPostingRule(config, "daily") };
    } catch (error) {
      throw new Error((result.days ? "This sync was posted. " : "") + "Daily setup failed. " + error.message);
    }
  }
  return { ...result, postingRule: postingRule(current) };
}

// A wake-up after midnight belongs to the missed evening. Keep the next
// evening eligible even when launchd delivered the previous run this morning.
export function scheduledSlot(now) {
  return daysBack(now, new Date(now).getHours() < 21 ? 1 : 0);
}

// Include late activity on the last completed day. launchd coalesces missed
// evenings, so a single wake may need to cover several local calendar days.
export function scheduledDays(now, since, through) {
  const start = through && through > since ? through : since;
  for (let days = 1; days < 31; days++) {
    if (daysBack(now, days - 1) <= start) return days;
  }
  return 31;
}

async function scheduledSync() {
  const config = readConfig();
  if (!config?.since || !config.scheduleId || !["remind", "daily"].includes(config.schedule) ||
      (config.schedule === "daily" && postingRule(config) !== "daily")) return;
  const now = Date.now();
  const slot = scheduledSlot(now);
  const previous = lastRun(config);
  if (previous?.slot === slot && previous.outcome !== "failed") return;
  const days = scheduledDays(now, config.since, previous?.through);
  const record = (outcome) => {
    const day = localDay(now);
    const through = outcome === "failed" ? previous?.through : day;
    const run = { day, slot, through, outcome };
    fs.writeFileSync(RECEIPT_FILE, JSON.stringify({ scheduleId: config.scheduleId, run }), { mode: 0o600 });
  };
  try {
    const snapshot = { ...await collect({ localOnly: true }), now };
    const payload = syncPayload(snapshot.stats, days, snapshot.now, config.since);
    if (!payload.length) return record("empty");
    const remind = config.schedule === "remind";
    if (remind && !job.confirm(preview(config, days, payload).question +
        `\n${payload[0].day} to ${payload.at(-1).day} · @${config.handle}\nIncludes tool and model totals, cost estimates, cache share, sessions and last activity.`))
      return record("skipped");
    await pushSync(config, days, remind ? "once" : undefined, snapshot, true);
    record("posted");
  } catch (error) {
    record("failed");
    throw error;
  }
}

function scheduleMessage(result) {
  if (!result.schedule) return "";
  if (result.schedule === "inactive") return job.supported
    ? ` No active Mac schedule. To restore it, run npx aitokenmaxxing@latest posting ${result.repair ?? "daily"}.`
    : " No built-in schedule here. Use a daily agent or system scheduler.";
  const last = result.lastRun;
  return ` At 9 PM local time this Mac will ${result.schedule === "remind" ? "ask before posting" : "post automatically"}.` +
    (last ? ` Last run on ${last.day} was ${last.outcome}.` : "");
}

// `connected` is the connection the person was just told about. Posting stops if it has changed since.
async function sync({ days = 7, json = false, post, as, connected } = {}) {
  let config = connected ?? readConfig();
  if (as && as.replace(/^@/, "") !== config?.handle) {
    throw new Error(`This computer is ${config ? `connected as @${config.handle}` : "not connected"} now, not as @${as.replace(/^@/, "")}. Nothing posted.`);
  }
  let snapshot;
  let r;
  err(dim("Reading your AI tool logs…"));
  if (!post && postingRule(config) === "ask") {
    const { stats, events } = await collect({ localOnly: true });
    snapshot = { events, now: Date.now() };
    r = preview(config, days, syncPayload(stats, days, snapshot.now));
    if (json) return out(JSON.stringify(r, null, 2));
    if (!r.needsChoice) return out(r.message);
    const terminal = process.stdout.isTTY && process.stdin.isTTY;
    if (terminal) await dropTyped(); // before the question, so that every key after it counts
    out(r.question);
    out(`Usage dates: ${r.preview.from} to ${r.preview.to}.`);
    out("Includes tool and model totals, estimated costs, cache share, sessions and last activity.");
    if (!terminal) {
      const window = (days === 7 ? "" : ` --days ${days}`) + (config?.handle ? ` --as ${config.handle}` : "");
      out("If you are an AI agent, ask your human which one they want. Never pick for them.");
      out(`  Post this time: npx aitokenmaxxing@latest sync${window} --post once`);
      out(`  Post every day: npx aitokenmaxxing@latest sync${window} --post daily`);
      return;
    }
    out("  1  Post this time");
    out("  2  Post every day without asking" + (job.supported ? " (9 PM on this Mac)" : " (requires a daily agent or script)"));
    out("  3  Not now");
    // Someone who just pasted the command from the site came to post, so there Enter means yes.
    // Leaving without an answer never does.
    const typed = await askLine(connected ? "Press Enter to post this time, or type 2 or 3: " : "Choose [3]: ");
    const answer = typed === "" && connected ? "1" : (typed ?? "").toLowerCase();
    if (["1", "once"].includes(answer)) post = "once";
    else if (["2", "daily"].includes(answer)) post = "daily";
    else return out("Nothing posted.");
  }
  if (!config) config = await login();
  r = await pushSync(config, days, post, snapshot);
  if (json) return out(JSON.stringify(r, null, 2));
  if (!r.days) return out(noUsage(days) + scheduleMessage(r));
  out(`Synced ${bold(`${r.days} day${r.days === 1 ? "" : "s"}`)} (${compact(r.tokens)} tokens) to ${bold(`@${r.handle}`)}.` + scheduleMessage(r));
  if (r.profileUrl) out(`  ${r.profileUrl}`);
  if (connected && r.postingRule !== "daily") out(dim("To update it later: npx aitokenmaxxing@latest sync"));
}

// ---------------------------------------------------------------------------------------------
// MCP server (`npx aitokenmaxxing mcp`): the same commands as tools an AI agent can call, over
// stdio JSON-RPC. Stdout carries only protocol messages.

const MCP_VERSIONS = ["2025-06-18", "2025-11-25", "2025-03-26", "2024-11-05"];

const MCP_INSTRUCTIONS = `aitokenmaxxing counts the AI coding tokens used on this computer, from the logs that Claude Code, Codex, Gemini CLI and other coding tools keep, and can post daily totals to a public profile on aitokenmaxxing.co.
- get_token_usage is local and private: call it whenever the user asks about their tokens, cost, models or limits. Costs are estimates at API prices, not a bill.
- sync_token_usage makes daily totals public. Ask every time unless the saved posting rule is daily. When it returns needsChoice, ask its question and offer exactly three choices: post this time (call again with post set to once), post every day without asking (call again with post set to daily), or not now (skip the upload and wait until tomorrow to ask again). Keep the same days on the follow-up call and pass the previewId from that preview. Never pick for the user. If there is no usage, skip the question.
- If this computer isn't connected, ask the user before connecting. Call connect_start, give the user the link, then call connect_finish with their code.
- Use set_posting_rule to stop the schedule (ask), schedule a daily confirmation (remind, Mac only), or always post (daily). Explain before they choose that daily and remind install a 9 PM local job on a Mac. Other systems need an agent or system scheduler.
- Never send prompts, code, file names or project names anywhere.
More: ${SITE}/skill.md`;

export const MCP_TOOLS = [
  {
    name: "get_token_usage",
    title: "Get token usage",
    description:
      "Read this computer's AI coding token usage from local logs: totals for today, the last 7 and 30 days and all time, with input, output, cache reads and writes, reasoning, estimated cost at API prices, and tokens by tool and model, plus streak, best day, busiest hour and Codex limits. Usage stays local. Cost estimates may use a public price list downloaded from GitHub.",
    inputSchema: {
      type: "object",
      properties: { includeDaily: { type: "boolean", description: "Also return totals for every day (longer)." } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "get_leaderboard",
    title: "Get leaderboard",
    description: "The public aitokenmaxxing.co leaderboard: rank, handle, total tokens, posts, streak and top model for the top 100.",
    inputSchema: {
      type: "object",
      properties: { range: { type: "string", enum: ["day", "week", "month", "all"], description: "Time range (default week)." } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "connect_start",
    title: "Start connecting this computer",
    description:
      "Start connecting this computer to the user's aitokenmaxxing account, only after they agree to sync. Returns a link: give it to the user to open, sign in (free) and approve. The page then shows a one-time code for connect_finish.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "connect_finish",
    title: "Finish connecting this computer",
    description: "Finish connecting with the code the user copied from the approval page (it starts with btc_ and works once, within 10 minutes).",
    inputSchema: {
      type: "object",
      properties: { code: { type: "string", description: "The code from the approval page." } },
      required: ["code"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  },
  {
    name: "sync_token_usage",
    title: "Sync token usage",
    description:
      "Post daily totals to the user's public aitokenmaxxing.co profile and friends' feeds, replacing this computer's totals for those days. Sends tokens per tool, top models with tokens and estimated cost, cache share, session count and last activity time per day. Never sends prompts, code, file names or project names. Ask every time unless the saved rule is daily. For a needsChoice result, offer exactly these choices: post this time (post: once), post every day without asking (post: daily), or not now (skip the upload and wait until tomorrow to ask again). Never pick for the user. Skip the question if there is no usage. Needs a connected computer (see connect_start).",
    inputSchema: {
      type: "object",
      properties: {
        days: { type: "integer", minimum: 1, maximum: 31, description: "How many days to sync (default 7)." },
        post: { type: "string", enum: ["once", "daily"], description: "Omit for a preview under the ask rule. Set this only after the user chooses how to post." },
        previewId: { type: "string", description: "The previewId of the preview the user approved. Needed with post, unless the saved rule is daily." },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  {
    name: "set_posting_rule",
    title: "Set posting rule",
    description: "Set the posting rule on this connected computer. Use ask when the user wants to stop posting automatically, daily for automatic posts, or remind for a daily Mac confirmation. Daily and remind schedule a local 9 PM job on macOS. Other platforms need a daily agent or script.",
    inputSchema: {
      type: "object",
      properties: { rule: { type: "string", enum: ["ask", "daily", "remind"] } },
      required: ["rule"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

async function mcpTool(name, args) {
  if (name === "get_token_usage") {
    const report = jsonReport(await collect());
    if (!args.includeDaily) delete report.daily;
    return report;
  }
  if (name === "get_leaderboard") {
    const range = args.range ?? "week";
    if (!["day", "week", "month", "all"].includes(range)) throw new Error("range must be day, week, month or all.");
    const res = await fetch(`${SITE}/api/leaderboard?range=${range}`, { headers: { "User-Agent": CLIENT }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`The leaderboard answered HTTP ${res.status}.`);
    return res.json();
  }
  if (name === "connect_start") {
    const connected = readConfig();
    if (connected) {
      return { alreadyConnected: true, handle: connected.handle, profileUrl: `${SITE}/u/${connected.handle}`, postingRule: postingRule(connected) };
    }
    return { ...startLogin(), next: "Give the user this link. After they approve, ask them to paste the code it shows, then call connect_finish." };
  }
  if (name === "connect_finish") {
    const config = await finishLogin(args.code);
    return { connected: true, handle: config.handle, profileUrl: `${SITE}/u/${config.handle}`, postingRule: postingRule(config) };
  }
  if (name === "sync_token_usage") {
    const days = args.days ?? 7;
    if (!Number.isInteger(days) || days < 1 || days > 31) throw new Error("days must be a whole number from 1 to 31.");
    const post = args.post;
    if (post !== undefined && post !== "once" && post !== "daily") throw new Error("post must be once or daily.");
    const config = readConfig();
    if (!config) throw new Error("This computer isn't connected yet. Ask the user, then call connect_start.");
    if (post && postingRule(config) !== "daily") {
      // An approval covers one preview, under the connection and posting choice it was shown for.
      const snapshot = pendingPreviews.get(args.previewId);
      if (!snapshot)
        throw new Error("Preview first: call sync_token_usage without post, ask the user, then pass the previewId of the preview they approved.");
      if ((args.days ?? snapshot.days) !== snapshot.days || Date.now() - snapshot.now > 3600000 || !sameChoice(config, snapshot.config))
        throw new Error("Preview expired or changed. Preview again and ask before posting.");
      const result = await pushSync(snapshot.config, snapshot.days, post, snapshot);
      pendingPreviews.delete(args.previewId);
      return result;
    }
    if (post || postingRule(config) === "daily") return pushSync(config, days, post);
    return previewSync(config, days);
  }
  if (name === "set_posting_rule") {
    const config = readConfig();
    if (!config) throw new Error("This computer isn't connected yet. Ask the user, then call connect_start.");
    pendingPreviews.clear();
    return setPostingRule(config, args.rule);
  }
  throw new Error(`Unknown tool: ${name}`);
}

/** Answers one JSON-RPC message; notifications get no answer (null). */
export async function mcpHandle(msg) {
  if (!msg || typeof msg !== "object" || msg.id === undefined || msg.id === null || typeof msg.method !== "string") return null;
  const { id, method, params } = msg;
  const result = (r) => ({ jsonrpc: "2.0", id, result: r });
  const error = (code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
  switch (method) {
    case "initialize":
      return result({
        protocolVersion: MCP_VERSIONS.includes(params?.protocolVersion) ? params.protocolVersion : MCP_VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "aitokenmaxxing", title: "aitokenmaxxing", version: VERSION },
        instructions: MCP_INSTRUCTIONS,
      });
    case "ping":
      return result({});
    case "tools/list":
      return result({ tools: MCP_TOOLS });
    case "tools/call": {
      const name = params?.name;
      if (!MCP_TOOLS.some((t) => t.name === name)) return error(-32602, `Unknown tool: ${name}`);
      try {
        const data = await mcpTool(name, params.arguments ?? {});
        return result({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }] });
      } catch (e) {
        return result({ content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }], isError: true });
      }
    }
    default:
      return error(-32601, `Method not found: ${method}`);
  }
}

async function mcp() {
  const send = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
  const inFlight = new Set();
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.trim()) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
      continue;
    }
    // Calls run side by side, so a slow one never blocks a ping.
    const p = mcpHandle(msg)
      .then((reply) => reply && send(reply))
      .catch((e) => err(String(e)))
      .finally(() => inFlight.delete(p));
    inFlight.add(p);
  }
  await Promise.all(inFlight);
}

function help() {
  out(`${bold("aitokenmaxxing")} ${VERSION}: your token usage across AI coding tools, from the logs on this computer.

  ${bold("npx aitokenmaxxing")}             Show your usage and stats. Usage stays local. The CLI may download public prices.
      --json                        Print the stats as JSON
  ${bold("npx aitokenmaxxing@latest sync")}
                                    Review your last 7 days before posting unless daily is on
      --days <1-31>                 How many days to sync (default 7)
      --as <handle>                 Only if this computer is connected to that account
      --post <once|daily>           Approve this sync or allow future syncs without asking
                                    Scripts need approval to post unless the rule is daily
      --json                        Print the preview or sync result as JSON
  ${bold("npx aitokenmaxxing@latest posting [ask|remind|daily] [--json]")}
                                    Show or set the posting rule (remind and daily schedule this Mac at 9 PM)
  ${bold("npx aitokenmaxxing <code>")}      Connect this computer with the code from ${SITE.replace(/^https?:\/\/(www\.)?/, "")}/connect,
                                    then review your last 7 days before posting
  ${bold("npx aitokenmaxxing login")}       Connect this computer to your account (opens a browser)
      --code                        Paste a code instead (for servers without a browser)
      --start, --finish <code>      Connect in two steps, for AI agents: print a link, then
                                    finish with the code the page shows
  ${bold("npx aitokenmaxxing logout")}      Disconnect this computer (--force forgets it here if offline)
  ${bold("npx aitokenmaxxing mcp")}         Run as an MCP server so AI agents can use it as a tool

  Reads the logs of ${SOURCES.map((x) => x.tool).join(", ")}.
  Sync sends daily token totals per tool, model names and estimated API cost. Never prompts,
  code, file names or project names.

  For AI agents: ${SITE}/skill.md`);
}

async function main(argv) {
  const args = argv.slice(2);
  const flag = (f) => args.includes(f);
  const value = (f) => {
    const i = args.indexOf(f);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const joined = args.find((a) => /^--(days|finish|post|as)=/.test(a));
  if (joined) throw new Error(`Write a space instead of the = in ${joined}`);
  const postIndex = args.indexOf("--post");
  const post = value("--post");
  const command = args.find((a, i) => !a.startsWith("-") && !["--days", "--finish", "--post", "--as"].includes(args[i - 1])) || "stats";

  if (flag("--help") || flag("-h") || command === "help") return help();
  if (flag("--version") || flag("-v")) return out(VERSION);
  if (postIndex !== -1 && post !== "once" && post !== "daily") throw new Error("--post must be once or daily.");

  if (command === "stats") {
    if (!flag("--json")) err(dim("Reading your AI tool logs…"));
    const result = await collect();
    if (flag("--json")) out(JSON.stringify(jsonReport(result), null, 2));
    else printReport(result);
    return;
  }
  if (command === "scheduled-sync") return scheduledSync();
  const pairing = PAIR_CODE.test(command);
  if (pairing && post) throw new Error("Connecting always shows your totals first. Leave out --post.");
  if (command === "sync" || pairing) {
    const days = Number(value("--days") ?? 7);
    if (!Number.isInteger(days) || days < 1 || days > 31) throw new Error("--days must be a whole number from 1 to 31.");
    const as = value("--as");
    if (flag("--as") && (!as || as.startsWith("-"))) throw new Error("Add the account: --as <handle>");
    const options = { days, json: flag("--json"), post, as };
    return pairing ? connect(command, options) : sync(options);
  }
  if (command === "posting") {
    const config = readConfig();
    if (!config) throw new Error("This computer isn't connected yet. Run `npx aitokenmaxxing login` first.");
    const rule = args.slice(args.indexOf(command) + 1).find((a) => a !== "--json");
    const result = rule === undefined ? postingStatus(config) : setPostingRule(config, rule);
    return out(flag("--json") ? JSON.stringify(result, null, 2) : `Posting rule: ${result.postingRule}.${scheduleMessage(result)}`);
  }
  if (command === "login" && flag("--start")) {
    const r = startLogin();
    if (flag("--json")) return out(JSON.stringify(r, null, 2));
    out(`Open this link, sign in and approve this computer:\n  ${r.url}`);
    out(`Then finish with the code the page shows (within ${r.expiresInMinutes} minutes):\n  npx aitokenmaxxing login --finish <code>`);
    return;
  }
  if (command === "login" && flag("--finish")) {
    const code = value("--finish");
    if (!code || code.startsWith("-")) throw new Error("Add the code from the page: npx aitokenmaxxing login --finish <code>");
    const config = await finishLogin(code);
    if (flag("--json")) return out(JSON.stringify({ connected: true, handle: config.handle, profileUrl: `${SITE}/u/${config.handle}` }, null, 2));
    out(`Connected as ${bold(`@${config.handle}`)}. Run ${bold("npx aitokenmaxxing@latest sync")} to post your last 7 days.`);
    return;
  }
  if (command === "login") return void (await login({ code: flag("--code") }));
  if (command === "mcp") return mcp();
  if (command === "logout") return logout({ force: flag("--force") });
  help();
  process.exitCode = 1;
}

const isMain = (() => {
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (isMain) {
  main(process.argv).catch((e) => {
    err(`${fire("Error:")} ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 1;
  });
}
