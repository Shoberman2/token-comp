#!/usr/bin/env node
// aitokenmaxxing: how many tokens you burn in Claude Code and Codex, read from the logs those
// tools keep on this computer. `sync` posts daily totals (never prompts, code or file names)
// to www.aitokenmaxxing.co. No dependencies.

import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const VERSION = "0.1.0";
const CLIENT = `aitokenmaxxing/${VERSION}`;
const SITE = (process.env.AITOKENMAXXING_URL || "https://www.aitokenmaxxing.co").replace(/\/+$/, "");
const PRICES_URL = "https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json";
const HOME = os.homedir();
const CONFIG_DIR = path.join(process.env.XDG_CONFIG_HOME || path.join(HOME, ".config"), "aitokenmaxxing");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");
const DEVICE_FILE = path.join(CONFIG_DIR, "device.json");
const CACHE_DIR = path.join(process.env.XDG_CACHE_HOME || path.join(HOME, ".cache"), "aitokenmaxxing");
const PRICES_FILE = path.join(CACHE_DIR, "prices-v1.json");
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
// Finding and reading the logs

function walkJsonl(dir, outList = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return outList;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkJsonl(p, outList);
    else if (e.isFile() && e.name.endsWith(".jsonl")) outList.push(p);
  }
  return outList;
}

function claudeDirs() {
  const fromEnv = (process.env.CLAUDE_CONFIG_DIR || "").split(",").map((s) => s.trim()).filter(Boolean);
  const roots = fromEnv.length ? fromEnv : [path.join(HOME, ".claude"), path.join(HOME, ".config", "claude")];
  return [...new Set(roots.map((r) => path.join(r, "projects")))].filter((d) => fs.existsSync(d));
}

function codexDirs() {
  const root = process.env.CODEX_HOME || path.join(HOME, ".codex");
  return [path.join(root, "sessions"), path.join(root, "archived_sessions")].filter((d) => fs.existsSync(d));
}

// Logs are large (tool output is stored inline), so only lines containing one of the needles are
// decoded and parsed. Lines arrive in file order.
async function scanLines(file, needles, onLine) {
  const keys = needles.map((n) => Buffer.from(n));
  const fh = await fs.promises.open(file, "r");
  const CHUNK = 4 << 20;
  let carry = null;
  try {
    for (;;) {
      const chunk = Buffer.allocUnsafe(CHUNK);
      const { bytesRead } = await fh.read(chunk, 0, CHUNK, null);
      if (!bytesRead) break;
      let buf = chunk.subarray(0, bytesRead);
      if (carry) {
        buf = Buffer.concat([carry, buf]);
        carry = null;
      }
      const last = buf.lastIndexOf(10);
      if (last < 0) {
        carry = buf;
        continue;
      }
      const body = buf.subarray(0, last);
      carry = Buffer.from(buf.subarray(last + 1));
      eachMatchingLine(body, keys, onLine);
    }
    if (carry && carry.length) eachMatchingLine(carry, keys, onLine);
  } finally {
    await fh.close();
  }
}

function eachMatchingLine(body, keys, onLine) {
  // Next match of each needle, searched again only once the scan has passed it.
  const next = keys.map((k) => body.indexOf(k));
  let pos = 0;
  while (pos < body.length) {
    let hit = -1;
    for (let j = 0; j < keys.length; j++) {
      if (next[j] >= 0 && next[j] < pos) next[j] = body.indexOf(keys[j], pos);
      if (next[j] >= 0 && (hit < 0 || next[j] < hit)) hit = next[j];
    }
    if (hit < 0) return;
    const start = body.lastIndexOf(10, hit) + 1;
    let end = body.indexOf(10, hit);
    if (end < 0) end = body.length;
    try {
      onLine(body.toString("utf8", start, end));
    } catch {
      // One odd line never stops the scan.
    }
    pos = end + 1;
  }
}

function num(v) {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
}

// Each usage event: one model call with its token counts.
// input excludes cached tokens; total = input + cacheRead + cacheWrite + output.
export async function readClaude(onEvent) {
  const seen = new Set();
  let files = 0;
  for (const dir of claudeDirs()) {
    for (const file of walkJsonl(dir)) {
      files++;
      await scanLines(file, ['"usage"'], (line) => {
        let d;
        try {
          d = JSON.parse(line);
        } catch {
          return;
        }
        const msg = d?.message;
        const u = msg?.usage;
        if (d?.type !== "assistant" || !u || !d.timestamp) return;
        // Claude Code writes one line per content block with the same usage, and resumed sessions
        // copy earlier lines into new files.
        const key =
          typeof msg.id === "string" && typeof d.requestId === "string"
            ? `${msg.id}:${d.requestId}`
            : typeof d.uuid === "string"
              ? d.uuid
              : null;
        if (key) {
          if (seen.has(key)) return;
          seen.add(key);
        }
        const ts = Date.parse(d.timestamp);
        if (!Number.isFinite(ts)) return;
        const cacheWrite = num(u.cache_creation_input_tokens);
        const cacheWrite1h = Math.min(cacheWrite, num(u.cache_creation?.ephemeral_1h_input_tokens));
        const ev = {
          tool: "Claude Code",
          ts,
          model: typeof msg.model === "string" && msg.model ? msg.model : "unknown",
          input: num(u.input_tokens),
          output: num(u.output_tokens),
          cacheRead: num(u.cache_read_input_tokens),
          cacheWrite,
          cacheWrite1h,
          reasoning: num(u.output_tokens_details?.thinking_tokens),
          fast: u.speed === "fast",
          session: `claude:${typeof d.sessionId === "string" ? d.sessionId : file}`,
          project: typeof d.cwd === "string" && d.cwd ? path.basename(d.cwd) : "",
          sidechain: d.isSidechain === true,
        };
        if (ev.input + ev.output + ev.cacheRead + ev.cacheWrite > 0 && ev.model !== "<synthetic>") onEvent(ev);
      });
    }
  }
  return files;
}

export async function readCodex(onEvent, onLimits) {
  const seen = new Set();
  let files = 0;
  for (const dir of codexDirs()) {
    for (const file of walkJsonl(dir)) {
      files++;
      let model = "gpt-5-codex";
      let project = "";
      let prevTotal = -1;
      await scanLines(file, ['"token_count"', '"turn_context"', '"session_meta"'], (line) => {
        let d;
        try {
          d = JSON.parse(line);
        } catch {
          return;
        }
        const p = d?.payload;
        if (!p) return;
        if (d.type === "session_meta" && typeof p.cwd === "string" && p.cwd) project = path.basename(p.cwd);
        if (d.type === "turn_context") {
          if (typeof p.model === "string" && p.model) model = p.model;
          if (typeof p.cwd === "string" && p.cwd) project = path.basename(p.cwd);
          return;
        }
        if (d.type !== "event_msg" || p.type !== "token_count") return;
        const ts = Date.parse(d.timestamp);
        if (!Number.isFinite(ts)) return;
        if (p.rate_limits) onLimits(ts, p.rate_limits);
        const info = p.info;
        const last = info?.last_token_usage;
        const total = num(info?.total_token_usage?.total_tokens);
        if (!last) return;
        // Codex repeats a token_count when nothing changed, and forked sessions replay the parent's
        // events, sometimes with new timestamps. A call is identified by the running total it
        // brought the thread to plus its own counts, which a replay keeps.
        if (total && total === prevTotal) return;
        prevTotal = total || prevTotal;
        const key = total
          ? `${total}|${num(last.input_tokens)}|${num(last.cached_input_tokens)}|${num(last.output_tokens)}|${num(last.reasoning_output_tokens)}`
          : `${d.timestamp}|${num(last.total_tokens)}`;
        if (seen.has(key)) return;
        seen.add(key);
        const cached = num(last.cached_input_tokens);
        const cacheWrite = num(last.cache_write_input_tokens);
        const ev = {
          tool: "Codex",
          ts,
          model,
          input: Math.max(0, num(last.input_tokens) - cached - cacheWrite),
          output: num(last.output_tokens),
          cacheRead: cached,
          cacheWrite,
          cacheWrite1h: 0,
          reasoning: num(last.reasoning_output_tokens),
          fast: false,
          session: `codex:${file}`,
          project,
          sidechain: false,
        };
        if (ev.input + ev.output + ev.cacheRead + ev.cacheWrite > 0) onEvent(ev);
      });
    }
  }
  return files;
}

// ---------------------------------------------------------------------------------------------
// Prices (LiteLLM's public table, the same one ccusage uses), cached for a day

async function loadPrices() {
  try {
    const stat = fs.statSync(PRICES_FILE);
    if (Date.now() - stat.mtimeMs < DAY_MS) return JSON.parse(fs.readFileSync(PRICES_FILE, "utf8"));
  } catch {}
  try {
    const res = await fetch(PRICES_URL, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(String(res.status));
    const table = await res.json();
    const slim = {};
    for (const [name, e] of Object.entries(table)) {
      if (name.includes("/") || typeof e !== "object" || !e) continue;
      const i = e.input_cost_per_token;
      const o = e.output_cost_per_token;
      if (typeof i !== "number" || typeof o !== "number") continue;
      const fast = e.provider_specific_entry && typeof e.provider_specific_entry.fast === "number" ? e.provider_specific_entry.fast : 1;
      slim[name.toLowerCase()] = [
        i,
        o,
        typeof e.cache_read_input_token_cost === "number" ? e.cache_read_input_token_cost : i,
        typeof e.cache_creation_input_token_cost === "number" ? e.cache_creation_input_token_cost : i,
        typeof e.cache_creation_input_token_cost_above_1hr === "number" ? e.cache_creation_input_token_cost_above_1hr : null,
        fast,
      ];
    }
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

async function collect() {
  const events = [];
  let limits = null;
  const started = Date.now();
  const claudeFiles = await readClaude((ev) => events.push(ev));
  const codexFiles = await readCodex(
    (ev) => events.push(ev),
    (ts, rl) => {
      if (!limits || ts > limits.ts) limits = { ts, rl };
    }
  );
  const prices = await loadPrices();
  const stats = aggregate(events, makePricer(prices));
  return { stats, limits, prices: Boolean(prices), claudeFiles, codexFiles, ms: Date.now() - started };
}

function windowName(minutes) {
  if (minutes === 300) return "5-hour";
  if (minutes === 10080) return "Weekly";
  if (minutes % 1440 === 0) return `${minutes / 1440}-day`;
  if (minutes % 60 === 0) return `${minutes / 60}-hour`;
  return `${minutes}-minute`;
}

function printReport({ stats: s, limits, prices, claudeFiles, codexFiles }) {
  if (!s.all.tokens) {
    out(bold("No Claude Code or Codex usage found on this computer."));
    out(dim(`Looked in ${[...claudeDirs(), ...codexDirs()].join(", ") || "~/.claude/projects and ~/.codex/sessions"}.`));
    return;
  }
  const costCell = (t) => (prices ? (t.unpriced && !t.cost ? "n/a" : usd(t.cost)) : "n/a");

  out();
  out(`${fire(bold("AI Token Maxxing"))}  ${dim(`your usage on this computer · ${claudeFiles + codexFiles} logs read`)}`);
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
  out(dim(`  Costs are at standard API prices${prices ? "" : " (price list unavailable offline)"}. Nothing left this computer.`));
  out(`  Post your real daily totals: ${fire("npx aitokenmaxxing sync")}`);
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
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(c, null, 2), { mode: 0o600 });
  fs.chmodSync(CONFIG_FILE, 0o600);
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

function askLine(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stderr });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

const DONE_PAGE = `<!doctype html><meta charset="utf-8"><title>Connected</title>
<body style="font-family:-apple-system,system-ui,sans-serif;background:#09090b;color:#f4f1e8;display:grid;place-items:center;height:100vh;margin:0">
<div style="text-align:center"><h1 style="font-size:28px">Connected</h1><p style="color:#a7a7ad">Go back to your terminal. You can close this tab.</p></div>
<script>history.replaceState(null, "", "/connected")</script>`;

async function login({ code = false } = {}) {
  const name = os.hostname().replace(/\.(local|lan|home)$/i, "").slice(0, 40);
  // The page hands back a one-time code; only this process knows the verifier that turns it
  // into a token, so a code caught on the way is useless.
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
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
        err(`Opening your browser to connect this computer to AI Token Maxxing.`);
        err(dim(`If it doesn't open, visit:\n  ${url}`));
        err(dim(`On a server without a browser? Run: npx aitokenmaxxing login --code`));
        openBrowser(url);
      });
    });
  }

  oneTimeCode = oneTimeCode.trim();
  if (!/^btc_[0-9a-f]{32}$/.test(oneTimeCode)) throw new Error("That code doesn't look right. Run `npx aitokenmaxxing login` again.");
  const res = await fetch(`${SITE}/api/sync/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": CLIENT },
    body: JSON.stringify({ code: oneTimeCode, verifier }),
    signal: AbortSignal.timeout(30_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || typeof data.token !== "string") throw new Error(data.error || `Could not connect (HTTP ${res.status}).`);
  const config = { site: SITE, token: data.token, handle: data.handle || null, connectedAt: new Date().toISOString() };
  writeConfig(config);
  err(`Connected as ${bold(`@${config.handle}`)}.`);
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
    throw new Error(
      `Could not reach AI Token Maxxing to disconnect (${res.data?.error || `HTTP ${res.status}`}). This computer is still connected. ` +
        "Try again, or run `npx aitokenmaxxing logout --force` to forget it here only."
    );
  }
  fs.rmSync(CONFIG_FILE, { force: true });
  out(res.ok ? `Disconnected this computer from @${config.handle}.` : "Forgot the connection on this computer. It still works until revoked.");
}

async function sync({ days = 7 } = {}) {
  let config = readConfig();
  if (!config) config = await login();

  err(dim("Reading Claude Code and Codex logs…"));
  const result = await collect();
  const { stats } = result;
  const now = Date.now();
  const payload = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = daysBack(now, i);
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

  if (!payload.length) {
    out(`No Claude Code or Codex usage in the last ${days} days, so nothing to sync.`);
    return;
  }

  const res = await api("POST", "/api/sync", config.token, { client: CLIENT, device: deviceId(), days: payload });
  if (res.status === 401) {
    fs.rmSync(CONFIG_FILE, { force: true });
    throw new Error("This computer was disconnected. Run `npx aitokenmaxxing login`, then sync again.");
  }
  if (!res.ok) throw new Error(res.data.error || `Sync failed (HTTP ${res.status}).`);

  const total = payload.reduce((sum, d) => sum + d.tools.reduce((a, t) => a + t.tokens, 0), 0);
  out(`Synced ${bold(`${res.data.burns?.length ?? payload.length} day${payload.length === 1 ? "" : "s"}`)} (${compact(total)} tokens) to ${bold(`@${res.data.handle}`)}.`);
  if (res.data.profileUrl) out(`  ${res.data.profileUrl}`);
}

function help() {
  out(`${bold("aitokenmaxxing")} ${VERSION}: your Claude Code and Codex token usage, from the logs on this computer.

  ${bold("npx aitokenmaxxing")}             Show your usage and stats. Nothing leaves this computer.
  ${bold("npx aitokenmaxxing sync")}        Post your last 7 days of totals to aitokenmaxxing.co
      --days <1-31>                 How many days to sync (default 7)
  ${bold("npx aitokenmaxxing login")}       Connect this computer to your account (opens a browser)
      --code                        Paste a code instead (for servers without a browser)
  ${bold("npx aitokenmaxxing logout")}      Disconnect this computer (--force forgets it here if offline)
      --json                        Print the stats as JSON

  Sync sends daily token totals, model names and estimated API cost. Never prompts, code,
  file names or project names. Reads ~/.claude/projects and ~/.codex/sessions
  (or CLAUDE_CONFIG_DIR and CODEX_HOME).`);
}

async function main(argv) {
  const args = argv.slice(2);
  const flag = (f) => args.includes(f);
  const value = (f) => {
    const i = args.indexOf(f);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const command = args.find((a) => !a.startsWith("-") && a !== value("--days")) || "stats";

  if (flag("--help") || flag("-h") || command === "help") return help();
  if (flag("--version") || flag("-v")) return out(VERSION);

  if (command === "stats") {
    if (!flag("--json")) err(dim("Reading Claude Code and Codex logs…"));
    const result = await collect();
    if (flag("--json")) out(JSON.stringify(jsonReport(result), null, 2));
    else printReport(result);
    return;
  }
  if (command === "sync") {
    const days = Number(value("--days") ?? 7);
    if (!Number.isInteger(days) || days < 1 || days > 31) throw new Error("--days must be a whole number from 1 to 31.");
    return sync({ days });
  }
  if (command === "login") return void (await login({ code: flag("--code") }));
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
