import { Fragment } from "react";
import { ImageResponse } from "next/og";
import { compact } from "@/lib/format";
import { geistFonts } from "@/lib/og-fonts";
import { createPublicSupabaseClient } from "@/lib/supabase/server";
import { palette, splitDay, styleIndex } from "@/lib/wallet";

export const runtime = "nodejs";

// The picture for a synced day (npx aitokenmaxxing sync), used where a screenshot would go: the
// day's models as cards in a wallet. Square, and the 4:5 and 4:3 crops in the apps keep every
// label. The site never crops the sides, so it asks for ?fit=web and gets labels nearer the edge.
// The black pocket stays empty because the feed lays the total over it.

const SIZE = 1200;
const POCKET = 640; // where the pocket starts
const FIRST = 150; // the 4:3 crop hides everything above this

// Two models from one family share a color, so the edge between their cards has to show.
// The soft shadow along a card's top edge, 0 -8px 34px at 22%, as thin layers. A real blur draws the
// same picture but took the server three seconds.
const RADIUS = 64;
const ROOM = 60; // above the edge
// How dark the blur is `out` pixels from the edge.
const dark = (out: number) => 0.22 / (1 + Math.exp(out / 10));
// Widest first. Anything further in than these is hidden behind the card.
const SHADOW = Array.from({ length: 12 }, (_, i) => 40 - i * 4).map((out, i) => {
  const under = i ? dark(out + 2) : 0;
  const r = RADIUS + out;
  const y = ROOM - 8 - out;
  const bottom = ROOM + RADIUS;
  return {
    d: `M${-out} ${bottom}V${y + r}A${r} ${r} 0 0 1 ${r - out} ${y}H${SIZE + out - r}A${r} ${r} 0 0 1 ${SIZE + out} ${y + r}V${bottom}Z`,
    opacity: ((dark(out - 2) - under) / (1 - under)).toFixed(4),
  };
});

type Row = { name: string; tokens: number };

// The database builds breakdown, but read it as untrusted anyway.
function rows(value: unknown): Row[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((r): r is { name: unknown; tokens: unknown } => typeof r === "object" && r !== null)
    .map((r) => ({ name: typeof r.name === "string" ? r.name.slice(0, 60) : "", tokens: typeof r.tokens === "number" ? r.tokens : 0 }))
    .filter((r) => r.name && r.tokens > 0);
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
  const models = rows(breakdown.models);
  const parts = models.length
    ? splitDay(Number(burn.tokens), models, 4)
    : splitDay(Number(burn.tokens), rows(breakdown.tools), 4, "Other tools");
  // Biggest in front, like the wallet on a profile.
  const cards = parts.reverse().map(([name, tokens]) => ({ name, tokens, stock: palette[styleIndex(name)] }));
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
        <Fragment key={card.name}>
          {i === 0 ? null : (
            <svg width={SIZE} height={ROOM + RADIUS} viewBox={`0 0 ${SIZE} ${ROOM + RADIUS}`} style={{ position: "absolute", left: 0, top: FIRST + i * lip - ROOM }}>
              {SHADOW.map(({ d, opacity }) => (
                <path key={d} d={d} fill="#101018" fillOpacity={opacity} />
              ))}
            </svg>
          )}
          <div
            style={{
              position: "absolute",
              left: 0,
              top: i === 0 ? 0 : FIRST + i * lip,
              width: SIZE,
              height: SIZE,
              display: "flex",
              justifyContent: "space-between",
              padding: `${i === 0 ? FIRST + 34 : 34}px ${inset}px 0`,
              borderRadius: i === 0 ? 0 : RADIUS,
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
        </Fragment>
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
