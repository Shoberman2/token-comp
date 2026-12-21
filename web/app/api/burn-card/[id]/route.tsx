import { ImageResponse } from "next/og";
import { geistFonts } from "@/lib/og-fonts";
import { createPublicSupabaseClient } from "@/lib/supabase/server";
import { palette, styleIndex } from "@/lib/wallet";

export const runtime = "nodejs";

// The picture for a synced day (npx aitokenmaxxing sync), used where a screenshot would go: the
// day's models as cards in a wallet. Square, and the 4:5 and 4:3 crops in the apps keep every
// label. The site never crops the sides, so it asks for ?fit=web and gets labels nearer the edge.
// The black pocket stays empty because the feed lays the total over it.

const SIZE = 1200;
const POCKET = 640; // where the pocket starts
const FIRST = 150; // the 4:3 crop hides everything above this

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

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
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
  const inset = new URL(request.url).searchParams.get("fit") === "web" ? 72 : 170;
  const total = Number(burn.tokens);
  const named = rows(breakdown.models, 20);
  const all = named.length > 0 ? named : rows(breakdown.tools, 20);
  const shown = all.slice(0, all.length > 4 ? 3 : 4);
  const rest = total - shown.reduce((sum, r) => sum + r.tokens, 0);
  // Biggest in front, like the wallet on a profile.
  const cards = [...shown, ...(rest > 0 && shown.length < 4 ? [{ name: "Other models", tokens: rest }] : [])]
    .sort((a, b) => a.tokens - b.tokens)
    .map((card) => ({ ...card, stock: palette[styleIndex(card.name)] }));
  const lip = (POCKET - FIRST) / Math.max(1, cards.length);
  const front = cards.at(-1)?.stock.paper ?? palette[0].paper;

  return new ImageResponse(
    <div
      style={{
        width: SIZE,
        height: SIZE,
        display: "flex",
        position: "relative",
        overflow: "hidden",
        background: cards[0]?.stock.paper ?? palette[0].paper,
        fontFamily: "Geist",
      }}
    >
      {cards.map((card, i) => (
        <div
          key={card.name}
          style={{
            position: "absolute",
            left: 0,
            top: i === 0 ? 0 : FIRST + i * lip,
            width: SIZE,
            height: SIZE,
            display: "flex",
            justifyContent: "space-between",
            padding: `${i === 0 ? FIRST + 34 : 34}px ${inset}px 0`,
            borderRadius: i === 0 ? 0 : 64,
            // Two models from one family share a color, so the edge has to show.
            boxShadow: "0 -8px 34px rgba(16, 16, 24, 0.22)",
            background: card.stock.paper,
            color: card.stock.ink,
            fontSize: 48,
            fontWeight: 600,
            letterSpacing: -1.6,
          }}
        >
          <span style={{ maxWidth: 1000 - inset * 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{card.name}</span>
          <span>{compact(card.tokens)}</span>
        </div>
      ))}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: POCKET,
          width: SIZE,
          height: SIZE - POCKET,
          display: "flex",
          borderRadius: "64px 64px 0 0",
          background: "#101014",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: SIZE / 2 - 62,
          top: POCKET - 62,
          width: 124,
          height: 124,
          display: "flex",
          borderRadius: 62,
          background: front,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: inset,
          top: POCKET + 44,
          display: "flex",
          color: "#a7a7ad",
          fontSize: 32,
        }}
      >
        {dayLabel(burn.usage_day)}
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
