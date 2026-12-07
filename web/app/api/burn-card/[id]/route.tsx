import { ImageResponse } from "next/og";
import { geistFonts } from "@/lib/og-fonts";
import { createPublicSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

// The picture for a synced day (npx aitokenmaxxing sync), used where a screenshot would go.
// Square, with everything inside the middle so the 4:5 and 4:3 crops in the feed keep it,
// and the lower half left calm because the feed lays the total over it.

const SIZE = 1200;

type Row = { name: string; tokens: number };

// The database builds breakdown, but read it as untrusted anyway.
function rows(value: unknown, limit: number): Row[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((r): r is { name: unknown; tokens: unknown } => typeof r === "object" && r !== null)
    .map((r) => ({ name: typeof r.name === "string" ? r.name.slice(0, 60) : "", tokens: Number(r.tokens) }))
    .filter((r) => r.name && Number.isFinite(r.tokens) && r.tokens > 0)
    .slice(0, limit);
}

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

  const breakdown =
    burn.breakdown && typeof burn.breakdown === "object" && !Array.isArray(burn.breakdown)
      ? (burn.breakdown as Record<string, unknown>)
      : {};
  const tools = rows(breakdown.tools, 4);
  const models = rows(breakdown.models, 3);
  const top = Math.max(1, ...tools.map((t) => t.tokens));
  const share = Number(breakdown.cacheShare);
  const cache = breakdown.cacheShare != null && share >= 0 && share <= 1 ? Math.round(share * 100) : null;

  return new ImageResponse(
    <div
      style={{
        width: SIZE,
        height: SIZE,
        display: "flex",
        flexDirection: "column",
        background: "#09090b",
        color: "#f4f1e8",
        fontFamily: "Geist",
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
      fonts: await geistFonts(),
      // The URL changes whenever the numbers do; keep shared copies short so a deleted post's
      // picture goes away soon.
      headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" },
    }
  );
}
