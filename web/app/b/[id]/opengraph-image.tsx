import { ImageResponse } from "next/og";
import { geistFonts } from "@/lib/og-fonts";
import { getBurn } from "@/lib/store";
import { walletCards } from "@/lib/wallet";

export const runtime = "nodejs";
export const alt = "A daily AI usage post shared on aitokenmaxxing";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

function compactTokens(value: number) {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1).replace(".0", "")}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(".0", "")}K`;
  return String(value);
}

// The day's top model sticking out of a wallet, with the total on the pocket.
export default async function OpenGraphImage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const burn = await getBurn(id);
  const model = burn?.model || "Other models";
  // A person's own words belong on their link. A synced day's caption is written by the command.
  const caption = burn && !burn.imageUrl.includes("/api/burn-card/") ? burn.caption : undefined;
  const [card] = walletCards({ day: "", tokens: 1, models: [{ name: model, tokens: 1 }] });

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        overflow: "hidden",
        background: card.stock.paper,
        color: card.stock.ink,
        fontFamily: "Geist",
      }}
    >
      <svg viewBox="0 0 245 225" width={436} height={400} style={{ position: "absolute", right: -14, top: -34 }}>
        {card.layers.flatMap(({ d, dx, dy, shadow, face, edge }, layer) => [
          <path key={`s${layer}`} d={d} transform={`translate(${dx} ${dy})`} fill={shadow} />,
          <path key={`f${layer}`} d={d} fill={face} stroke={edge} strokeWidth={1.15} />,
        ])}
      </svg>
      <div style={{ position: "absolute", left: 64, top: 52, width: 690, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "block", fontSize: 50, fontWeight: 600, letterSpacing: -1.8, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {burn?.model ?? ""}
        </div>
        {caption ? <div style={{ display: "block", marginTop: 12, fontSize: 30, lineHeight: 1.3, lineClamp: 2 }}>{caption}</div> : null}
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 288,
          width: 1200,
          height: 342,
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          padding: "0 64px 48px",
          borderRadius: "56px 56px 0 0",
          background: "#101014",
          color: "#fafafa",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-end", fontSize: burn ? 148 : 72, fontWeight: 600, lineHeight: 1, letterSpacing: burn ? -5 : -3 }}>
          {burn ? compactTokens(burn.tokens) : "This burn has gone cold."}
          {burn ? <span style={{ marginLeft: 24, paddingBottom: 12, fontSize: 52, letterSpacing: -1.6 }}>tokens</span> : null}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 22, color: "#a7a7ad", fontSize: 32 }}>
          <span>{burn ? `@${burn.handle}` : ""}</span>
          <span style={{ color: "#fafafa", fontWeight: 600 }}>aitokenmaxxing</span>
        </div>
      </div>
      <div style={{ position: "absolute", left: 552, top: 240, width: 96, height: 96, display: "flex", borderRadius: 48, background: card.stock.paper }} />
    </div>,
    { ...size, fonts: await geistFonts() }
  );
}
