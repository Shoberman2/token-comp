import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aitokenmaxxing-test-"));
process.env.AITOKENMAXXING_HOME = tmp;
process.env.CLAUDE_CONFIG_DIR = path.join(tmp, "claude");
process.env.CODEX_HOME = path.join(tmp, "codex");
const { aggregate, daysBack, displayModel, makePricer, slimPrices } = await import("../bin/aitokenmaxxing.mjs");
const { SOURCES } = await import("../lib/sources/index.mjs");
const source = (id) => SOURCES.find((s) => s.id === id);
const readClaude = (cb) => source("claude").read(cb);
const readCodex = (cb, onLimits = () => {}) => source("codex").read(cb, { onLimits: (tool, ts, rl) => onLimits(ts, rl) });

const write = (file, lines) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
};

const usage = { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 1000, cache_creation_input_tokens: 100 };
const assistant = (id, req, ts, extra = {}) => ({
  type: "assistant",
  timestamp: ts,
  requestId: req,
  sessionId: "s1",
  cwd: "/work/burnt",
  message: { id, model: "claude-opus-5-5", usage },
  ...extra,
});

write(path.join(tmp, "claude/projects/p1/s1.jsonl"), [
  { type: "user", timestamp: "2026-12-05T10:00:00Z", message: { content: "how is usage counted?" } },
  assistant("msg_1", "req_1", "2026-12-05T10:00:01Z"),
  assistant("msg_1", "req_1", "2026-12-05T10:00:02Z"), // same call, second content block
  assistant("msg_2", "req_2", "2026-12-05T11:00:00Z", { isSidechain: true }),
]);
// A resumed session copies the first call into a new file.
write(path.join(tmp, "claude/projects/p1/s2.jsonl"), [assistant("msg_1", "req_1", "2026-12-05T10:00:01Z")]);

const tc = (ts, total, last) => ({
  timestamp: ts,
  type: "event_msg",
  payload: {
    type: "token_count",
    info: {
      total_token_usage: { total_tokens: total },
      last_token_usage: { input_tokens: last, cached_input_tokens: last - 5, output_tokens: 7, reasoning_output_tokens: 3, total_tokens: last + 7 },
    },
    rate_limits: { primary: { used_percent: 40, window_minutes: 10080, resets_at: 1796000000 } },
  },
});
write(path.join(tmp, "codex/sessions/2026/12/05/rollout-a.jsonl"), [
  { timestamp: "2026-12-05T09:00:00Z", type: "session_meta", payload: { cwd: "/work/burnt" } },
  { timestamp: "2026-12-05T09:00:01Z", type: "turn_context", payload: { model: "gpt-6.2-sol", cwd: "/work/burnt" } },
  tc("2026-12-05T09:00:02Z", 107, 100),
  tc("2026-12-05T09:00:03Z", 107, 100), // repeated with no change
  tc("2026-12-05T09:05:00Z", 264, 150),
]);
// A fork replays the parent's first event, once as-is and once with a new timestamp.
write(path.join(tmp, "codex/sessions/2026/12/05/rollout-b.jsonl"), [tc("2026-12-05T09:00:02Z", 107, 100)]);
write(path.join(tmp, "codex/sessions/2026/12/06/rollout-c.jsonl"), [tc("2026-12-06T08:00:00Z", 107, 100)]);
// Odd lines (a numeric cwd, an object id) are skipped without stopping the scan.
write(path.join(tmp, "claude/projects/p2/odd.jsonl"), [
  { type: "assistant", timestamp: "2026-12-05T12:00:00Z", cwd: 42, requestId: { toString: 1 }, message: { id: "msg_odd", model: 7, usage } },
]);

test("counts each Claude Code call once, across content blocks and resumed files", async () => {
  const events = [];
  await readClaude((e) => events.push(e));
  assert.equal(events.length, 3);
  assert.equal(events[0].input + events[0].output + events[0].cacheRead + events[0].cacheWrite, 1130);
  assert.equal(events[1].sidechain, true);
  assert.equal(events[0].project, "burnt");
  const odd = events.find((e) => e.project === "");
  assert.equal(odd.model, "unknown");
});

test("counts each Codex turn once and splits cached input out", async () => {
  const events = [];
  let limits = null;
  await readCodex((e) => events.push(e), (ts, rl) => (limits = rl));
  assert.equal(events.length, 2);
  assert.deepEqual(
    events.map((e) => [e.model, e.input, e.cacheRead, e.output, e.reasoning]),
    [
      ["gpt-6.2-sol", 5, 95, 7, 3],
      ["gpt-6.2-sol", 5, 145, 7, 3],
    ]
  );
  assert.equal(limits.primary.used_percent, 40);
});

test("aggregates days, tools, streaks and cache share", async () => {
  const events = [];
  await readClaude((e) => events.push(e));
  await readCodex((e) => events.push(e), () => {});
  const prices = { "claude-opus-5-5": [4e-6, 2e-5, 2e-7, 5e-6, null, 2], "gpt-6.2-sol": [2e-6, 1e-5, 1e-7, 2.5e-6, null, 1], unknown: [0, 0, 0, 0, null, 1] };
  const now = Date.parse("2026-12-05T20:00:00");
  const s = aggregate(events, makePricer(prices), now);
  assert.equal(s.all.tokens, 1130 * 3 + 107 + 157);
  assert.equal(s.toolsAll.get("Codex"), 264);
  assert.equal(s.streak.current, 1);
  assert.equal(s.sidechainShare, 1 / 3);
  assert.ok(s.all.cost > 0);
  assert.equal(s.all.unpriced, 0);
});

test("names models the way the site does", () => {
  assert.equal(displayModel("claude-opus-5-5"), "Claude Opus 5.5");
  assert.equal(displayModel("claude-fable-5-2"), "Claude Fable 5.2");
  assert.equal(displayModel("claude-sonnet-4-5-20250929"), "Claude Sonnet 4.5");
  assert.equal(displayModel("claude-3-5-sonnet-20241022"), "Claude Sonnet 3.5");
  assert.equal(displayModel("gpt-6.2-sol"), "GPT-6.2 Sol");
  assert.equal(displayModel("gpt-6-astra"), "GPT-6 Astra");
  assert.equal(displayModel("gpt-5-mini"), "GPT-5 mini");
  assert.equal(displayModel("grok-4.7"), "Grok 4.7");
  assert.equal(displayModel("google/gemini-4-neon"), "Gemini 4 Neon");
  assert.equal(displayModel("qwen/qwen4-max"), "Qwen 4 Max");
  assert.equal(displayModel("moonshotai/kimi-k3.1-pro"), "Kimi K3.1 Pro");
  assert.equal(displayModel("deepseek/deepseek-v4.1"), "DeepSeek V4.1");
  assert.equal(displayModel("mistral/mistral-large-4"), "Mistral Large 4");
});

test("uses a cost the tool recorded, and prices provider-prefixed models", () => {
  const slim = slimPrices({
    "grok-4": { input_cost_per_token: 3e-6, output_cost_per_token: 1.5e-5 },
    "xai/grok-4": { input_cost_per_token: 9, output_cost_per_token: 9 },
    "openrouter/acme/coder-1": { input_cost_per_token: 5e-6, output_cost_per_token: 5e-6 },
    "acme/coder-1": { input_cost_per_token: 1e-6, output_cost_per_token: 2e-6, cache_read_input_token_cost: 1e-7 },
    "xai/grok-9": { input_cost_per_token: 2e-6, output_cost_per_token: 1e-5 },
    "sample_spec": { input_cost_per_token: "n/a" },
  });
  assert.deepEqual(slim["grok-4"].slice(0, 2), [3e-6, 1.5e-5]); // the maker's own entry wins
  assert.deepEqual(slim["coder-1"].slice(0, 3), [1e-6, 2e-6, 1e-7]); // not the reseller's
  assert.deepEqual(slim["grok-9"].slice(0, 2), [2e-6, 1e-5]); // filled from the prefixed entry
  assert.equal(slim.sample_spec, undefined);
  const price = makePricer(slim);
  const ev = { model: "grok-9", input: 1000, output: 100, cacheRead: 0, cacheWrite: 0, cacheWrite1h: 0 };
  assert.ok(Math.abs(price(ev) - (1000 * 2e-6 + 100 * 1e-5)) < 1e-12);
  assert.equal(price({ ...ev, cost: 0.5 }), 0.5);
});

test("steps back by calendar day across daylight-saving changes", () => {
  const saved = process.env.TZ;
  process.env.TZ = "America/New_York";
  try {
    // 2026-11-01 is the day clocks fall back in New York (a 25-hour day).
    const lateNight = new Date(2026, 10, 1, 23, 30).getTime();
    assert.deepEqual([0, 1, 2].map((i) => daysBack(lateNight, i)), ["2026-11-01", "2026-10-31", "2026-10-30"]);
    // 2026-03-08 is the day clocks spring forward (a 23-hour day).
    const earlyMorning = new Date(2026, 2, 9, 0, 30).getTime();
    assert.deepEqual([0, 1, 2].map((i) => daysBack(earlyMorning, i)), ["2026-03-09", "2026-03-08", "2026-03-07"]);
  } finally {
    if (saved === undefined) delete process.env.TZ;
    else process.env.TZ = saved;
  }
});

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
