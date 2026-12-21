"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { compact, withCommas } from "@/lib/format";
import { walletCards, type WalletDay } from "@/lib/wallet";

type Snapshot = {
  day: WalletDay;
  stamp: string;
  exact: boolean;
  night: boolean;
  front?: string | null;
};

// A local, portable image. The renderer only receives the selected day's model
// totals, never a profile, a private invitation code, session data or cost.
function draw(canvas: HTMLCanvasElement, { day, stamp, exact, night, front }: Snapshot) {
  const cards = walletCards(day);
  const count = exact ? withCommas : compact;
  const featured = cards.find((card) => card.name === front) ?? cards.at(-1);
  const height = 376 + 67 * cards.length;
  canvas.width = 1080;
  canvas.height = height * 3;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.scale(3, 3);
  ctx.fillStyle = night ? "#0e0e10" : "#ffffff";
  ctx.fillRect(0, 0, 360, height);
  const ink = night ? "#fafafa" : "#101014";
  const fog = night ? "#b4b4b8" : "#626269";
  const font = getComputedStyle(canvas).fontFamily;
  function text(
    label: string,
    x: number,
    y: number,
    size: number,
    color: string,
    align: CanvasTextAlign = "left",
    max = 320,
  ) {
    if (!ctx) return 0;
    ctx.font = `600 ${size}px ${font}`;
    ctx.letterSpacing = `${-size * (size > 30 ? 0.064 : 0.035)}px`;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(label, x, y, max);
    return Math.min(max, ctx.measureText(label).width);
  }
  text("aitokenmaxxing", 22, 35, 17, ink);
  text(stamp, 338, 35, 14, fog, "right");
  text(count(day.tokens), 180, 103, exact ? 43 : 58, ink, "center", 312);
  text("tokens used", 180, 127, 16, fog, "center");
  let y = 154;
  for (const card of cards) {
    const expanded = card === featured;
    const h = expanded ? 198 : 67;
    const color = card.stock.ink;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(16, y, 328, h + (card === cards.at(-1) ? 0 : 22), 22);
    ctx.shadowColor = "rgba(0,0,0,.15)";
    ctx.shadowBlur = 23;
    ctx.fillStyle = card.stock.paper;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.clip();
    const width = text(count(card.tokens), 327, y + 40, exact ? 16 : 20, color, "right", 139);
    const max = 284 - width;
    let label = card.name;
    ctx.font = `600 18px ${font}`;
    while (label.length && ctx.measureText(label + "…").width > max) label = label.slice(0, -1);
    text(label === card.name ? label : label + "…", 33, y + 40, 18, color, "left", max);
    if (expanded) {
      text(card.share, 33, y + 139, 42, color);
      text("of daily usage", 33, y + 162, 15, color);
      ctx.translate(150, y + 52);
      ctx.scale(0.84, 0.84);
      ctx.lineWidth = 1.15;
      card.layers.forEach(({ d, dx, dy, shadow, shade, face, edge }, i) => {
        const shape = new Path2D(d);
        ctx.save();
        ctx.translate(dx, dy);
        ctx.fillStyle = shadow;
        ctx.fill(shape);
        ctx.restore();
        ctx.fillStyle = i < card.faint ? shade : face;
        ctx.fill(shape);
        ctx.strokeStyle = edge;
        ctx.stroke(shape);
      });
    }
    ctx.restore();
    y += h;
  }
  text("What’s your top model?", 180, y + 40, 18, ink, "center");
  text("aitokenmaxxing.co", 180, y + 62, 14, fog, "center");
}

export function WalletShare({ day, stamp, exact, night, front, onClose }: Snapshot & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState<File>();
  const [message, setMessage] = useState("");
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    let cancelled = false;
    const fail = () => {
      if (!cancelled) setMessage("Couldn’t prepare your image. Close and try again.");
    };
    document.fonts.ready
      .then(() => {
        if (cancelled || !canvas.current) return;
        draw(canvas.current, { day, stamp, exact, night, front });
        canvas.current.toBlob((blob) => {
          if (!blob) return fail();
          if (!cancelled) setFile(new File([blob], `aitokenmaxxing-${day.day}.png`, { type: "image/png" }));
        });
      })
      .catch(fail);
    return () => {
      cancelled = true;
      modal.close();
    };
  }, [day, stamp, exact, night, front]);

  async function share() {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: "My daily token wallet" });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setMessage("Couldn’t open sharing. Save the image and send it from your photos or files.");
    }
  }

  function download() {
    if (!file) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
  }

  const canShare = file && navigator.canShare?.({ files: [file] });
  return (
    <dialog
      ref={dialog}
      aria-labelledby="share-day-title"
      className="sheet bg-ink text-bone"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between">
          <h2 id="share-day-title" className="text-2xl font-semibold tracking-tight">
            Share your day
          </h2>
          <button type="button" className="btn btn-soft btn-round" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <canvas
          ref={canvas}
          className="mx-auto max-h-[51dvh] max-w-full rounded-2xl ring-1 ring-line"
          aria-label={`${stamp}, ${withCommas(day.tokens)} tokens. ${walletCards(day).reverse().map((card) => card.name + " " + withCommas(card.tokens)).join(", ")}`}
        />
        <p role="status" className="text-center text-sm text-fog">
          {message || (file ? "Only what you see here goes in the image." : "Preparing your image…")}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            className={`btn ${canShare ? "btn-soft" : "btn-primary"} btn-md flex-1`}
            onClick={download}
            disabled={!file}
          >
            <Download size={17} /> Save image
          </button>
          {canShare && (
            <button type="button" className="btn btn-primary btn-md flex-1" onClick={share}>
              <Share size={17} /> Share
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
