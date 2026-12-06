import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aitokenmaxxing-grok-"));
process.env.AITOKENMAXXING_HOME = tmp;
const { default: grok } = await import("../lib/sources/grok.mjs");

const usage = (input, cached, output, reasoning, ticks) => ({
  inputTokens: input,
  outputTokens: output,
  cachedReadTokens: cached,
  cacheCreationTokens: 0,
  reasoningTokens: reasoning,
  totalTokens: input + output,
  modelCalls: 1,
  costUsdTicks: ticks,
});
const dir = path.join(tmp, ".grok/sessions", encodeURIComponent("/Users/me/work/burnt"), "01a2-session");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(
  path.join(dir, "usage.json"),
  JSON.stringify({
    sessionId: "01a2-session",
    session: { primaryModelId: "grok-4.7" },
    turns: [
      { turnNumber: 1, endedAt: "2026-12-05T10:00:00.000+00:00", ...usage(1000, 800, 50, 20, 1e8), modelUsage: { "grok-4.7": usage(1000, 800, 50, 20, 1e8) } },
      { turnNumber: 2, endedAt: "2026-12-05T10:05:00.000+00:00", ...usage(0, 0, 0, 0, 0), modelUsage: { "grok-4.7": usage(0, 0, 0, 0, 0) } },
      // An older turn without a per-model split.
      { turnNumber: 3, endedAt: "2026-12-06T09:00:00Z", ...usage(500, 0, 10, 0, 0) },
    ],
  })
);
// A half-written file is skipped.
fs.mkdirSync(path.join(dir, "..", "02b3-session"));
fs.writeFileSync(path.join(dir, "..", "02b3-session", "usage.json"), '{"sessionId": "02b3", "turns": [');

test("reads Grok Build turns with cached input split out and its own cost", async () => {
  const events = [];
  const files = await grok.read((e) => events.push(e));
  assert.equal(files, 1);
  assert.equal(events.length, 2); // the empty turn is skipped
  const [a, b] = events;
  assert.equal(a.tool, "Grok Build");
  assert.equal(a.model, "grok-4.7");
  assert.deepEqual([a.input, a.cacheRead, a.output, a.reasoning], [200, 800, 50, 20]);
  assert.equal(a.input + a.cacheRead + a.cacheWrite + a.output, 1050); // Grok's own total
  assert.equal(a.cost, 0.01);
  assert.equal(a.project, "burnt");
  assert.equal(a.session, "grok:01a2-session");
  assert.equal(b.model, "grok-4.7");
  assert.equal(b.cost, undefined);
  assert.equal(new Date(b.ts).toISOString(), "2026-12-06T09:00:00.000Z");
});

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
