// Format helpers for local usage sources.
import path from "node:path";
import { num, projectName, scanLines, toMs } from "../util.mjs";

export function list(value) {
  return Array.isArray(value) ? value : [];
}

export function parseJson(value) {
  if (typeof value !== "string") return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export async function scanJson(file, needles, onRecord) {
  try {
    await scanLines(file, needles, (line) => {
      const record = parseJson(line);
      if (record && typeof record === "object") onRecord(record);
    });
  } catch {
    // The tool may rotate or remove a file while it is being read.
  }
}

export function events(source, onEvent) {
  const seen = new Set();
  return ({ time, model, session, cwd, input, output, cacheRead, cacheWrite, cacheWrite1h, reasoning, sidechain, cost }, key) => {
    const ts = toMs(time);
    input = num(input);
    output = num(output);
    cacheRead = num(cacheRead);
    cacheWrite = num(cacheWrite);
    if (!(ts > 0) || !(input + output + cacheRead + cacheWrite) || (key != null && seen.has(key))) return;
    if (key != null) seen.add(key);
    const event = {
      tool: source.tool,
      ts: Math.floor(ts),
      model: typeof model === "string" && model.trim() ? model : "unknown",
      input,
      output,
      cacheRead,
      cacheWrite,
      cacheWrite1h: Math.min(cacheWrite, num(cacheWrite1h)),
      reasoning: Math.min(output, num(reasoning)),
      fast: false,
      session: `${source.id}:${session}`,
      project: projectName(typeof cwd === "string" ? cwd.replaceAll("\\", path.sep) : cwd),
      sidechain: sidechain === true,
    };
    // A recorded cost of 0 usually means a plan or subscription, not a free call; leave those to
    // the API price list like every other tool.
    if (typeof cost === "number" && Number.isFinite(cost) && cost > 0) event.cost = cost;
    onEvent(event);
  };
}

// Pi and OpenClaw store independent camelCase usage buckets.
export function camelUsage(usage) {
  return {
    input: usage.input,
    output: usage.output,
    cacheRead: usage.cacheRead,
    cacheWrite: usage.cacheWrite,
    cacheWrite1h: usage.cacheWrite1h,
    reasoning: usage.reasoningTokens ?? usage.reasoning,
    cost: usage.cost?.total,
  };
}
