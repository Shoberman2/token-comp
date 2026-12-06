import { ImageResponse } from "next/og";
import { createPublicSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

// The picture for a synced day (npx aitokenmaxxing sync), used where a screenshot would go.
// Square, with everything inside the middle so the 4:5 and 4:3 crops in the feed keep it,
// and the lower half left calm because the feed lays the total over it.

const SIZE = 1200;

type Breakdown = {
  tools?: { name: string; tokens: number }[];
  models?: { name: string; tokens: number }[];
  cacheShare?: number | null;
};

function compact(value: number) {
  if (value >= 1e9) return `${(value / 1e9).toFixed(value >= 1e10 ? 0 : 1).replace(/\.0$/, "")}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(value >= 1e7 ? 0 : 1).replace(/\.0$/, "")}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(value >= 1e4 ? 0 : 1).replace(/\.0$/, "")}K`;
  return String(Math.round(value));
}

function dayLabel(day: string | null) {
  if (!day) return "";
  const d = new Date(`${day}T12:00:00Z`);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = createPublicSupabaseClient();
  const { data: burn } = /^[0-9a-f-]{36}$/i.test(id) && supabase
    ? await supabase
        .from("burns")
        .select("tokens, usage_day, breakdown, source")
        .eq("id", id)
        .maybeSingle()
    : { data: null };

  if (!burn || burn.source !== "sync") {
    return new Response("Not found", { status: 404 });
  }

  const breakdown = (burn.breakdown ?? {}) as Breakdown;
  const tools = (breakdown.tools ?? []).filter((t) => t.tokens > 0);
  const models = (breakdown.models ?? []).slice(0, 3);
  const top = Math.max(1, ...tools.map((t) => t.tokens));
  const cache = typeof breakdown.cacheShare === "number" ? Math.round(breakdown.cacheShare * 100) : null;

  return new ImageResponse(
    <div
      style={{
        width: SIZE,
        height: SIZE,
        display: "flex",
        flexDirection: "column",
        background: "#09090b",
        color: "#f4f1e8",
        fontFamily: "sans-serif",
        padding: "190px 160px 0",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", color: "#8d8d94", fontSize: 30 }}>
        <span>{`Synced · ${dayLabel(burn.usage_day)}`}</span>
        <span>{cache !== null ? `${cache}% from cache` : ""}</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: 56, gap: 34 }}>
        {tools.map((tool) => (
          <div key={tool.name} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 40, fontWeight: 700 }}>
              <span>{tool.name}</span>
              <span>{compact(tool.tokens)}</span>
            </div>
            <div style={{ display: "flex", height: 18, borderRadius: 9, background: "#1c1c21" }}>
              <div
                style={{
                  width: `${Math.max(3, (tool.tokens / top) * 100)}%`,
                  height: 18,
                  borderRadius: 9,
                  background: "#d8d8de",
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: 48, gap: 12, color: "#a7a7ad", fontSize: 30 }}>
        {models.map((model) => (
          <div key={model.name} style={{ display: "flex", justifyContent: "space-between" }}>
            <span>{model.name}</span>
            <span>{compact(model.tokens)}</span>
          </div>
        ))}
      </div>
    </div>,
    {
      width: SIZE,
      height: SIZE,
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    }
  );
}
