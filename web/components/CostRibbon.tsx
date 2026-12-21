"use client";

import { useEffect, useRef, useState } from "react";
import { usd } from "@/lib/format";
import { costs, stock, totalCost } from "@/lib/home-demo";
import { blend } from "@/lib/wallet";

type Fold = { name: string; cost: number; size: number; paper: string; ink: string; mid: string; low: string; high: string };

const LAYERS = 12;
const ink = { paper: "#101014", ink: "#fafafa", high: "#a9a9b2", low: "#000000", mid: "#4a4a52" };

// Each fold is as big as its price, with room for its label. The total closes the strip.
function folds(length: number, least: number, last: number): Fold[] {
  const spare = length - last - least * costs.length;
  return [
    ...costs.map((c) => ({ ...c, ...stock(c.name), size: least + (spare * c.cost) / totalCost })),
    { name: "Total", cost: totalCost, size: last, ...ink },
  ];
}

const wide = folds(1080, 116, 262);
const tall = folds(560, 66, 128);

/** A strip of folded paper. `open` runs from 0, pressed shut, to 1. */
function Strip({ open, vertical, className }: { open: number; vertical?: boolean; className: string }) {
  const list = vertical ? tall : wide;
  const [w, h] = vertical ? [350, 596] : [1080, 372];
  const squeeze = 0.2 + 0.8 * open;
  const depth = vertical ? 22 + 34 * (1 - open) : 34 + 60 * (1 - open);
  const cross = vertical ? 286 : 250;
  const step = vertical ? 3.2 : 5.6;
  const length = list.reduce((sum, f) => sum + f.size, 0) * squeeze;
  const starts = list.map((_, i) => list.slice(0, i).reduce((sum, f) => sum + f.size * squeeze, 0));
  const origin = ((vertical ? 560 : 1080) - length) / 2 + (vertical ? 8 : 0);
  const text = Math.max(0, (open - 0.72) / 0.28);

  const point = (along: number, across: number) => (vertical ? `${across.toFixed(1)} ${along.toFixed(1)}` : `${along.toFixed(1)} ${across.toFixed(1)}`);
  const face = (i: number, shift: number) => {
    const a = origin + starts[i];
    const b = a + list[i].size * squeeze;
    const at = 3 + shift + (i % 2 ? depth : 0);
    const to = 3 + shift + (i % 2 ? 0 : depth);
    return `M${point(a, at)} L${point(b, to)} L${point(b, to + cross)} L${point(a, at + cross)}Z`;
  };

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} aria-hidden>
      {Array.from({ length: LAYERS }, (_, k) => LAYERS - k).map((layer) =>
        list.map((f, i) => (
          <path
            key={`${layer}-${f.name}`}
            d={face(i, layer * step)}
            fill={blend(f.low, f.mid, i % 2 ? 0.55 : 0.85)}
            stroke={blend(f.mid, f.high, 0.55)}
            strokeWidth={0.9}
            strokeLinejoin="round"
          />
        )),
      )}
      {list.map((f, i) => {
        const size = f.size * squeeze;
        const slope = ((i % 2 ? -1 : 1) * depth) / size;
        const from = 3 + (i % 2 ? depth : 0);
        const a = origin + starts[i];
        const big = f.name === "Total" || f.cost === Math.max(...costs.map((c) => c.cost));
        return (
          <g key={f.name}>
            <path d={face(i, 0)} fill={f.paper} stroke={blend(f.mid, f.high, 0.75)} strokeWidth={1.1} strokeLinejoin="round" />
            {i % 2 ? <path d={face(i, 0)} fill={f.low} opacity={0.07} /> : null}
            <g
              fill={f.ink}
              opacity={text}
              fontWeight={600}
              style={{ fontKerning: "none" }}
              transform={vertical ? `matrix(1 0 ${slope} 1 ${from} ${a})` : `matrix(1 ${slope} 0 1 ${a} ${from})`}
            >
              {vertical ? (
                <>
                  <text x={20} y={big ? 40 : size / 2 + 7} fontSize={20} letterSpacing="-.03em">{f.name}</text>
                  <text x={cross - 20} y={big ? size - 24 : size / 2 + 8} textAnchor="end" fontSize={big ? 52 : 23} letterSpacing="-.03em">
                    {usd(f.cost)}
                  </text>
                </>
              ) : (
                <>
                  <text x={20} y={42} fontSize={20} letterSpacing="-.03em">{f.name}</text>
                  <text x={18} y={cross - 26} fontSize={big ? 68 : 36} letterSpacing="-.03em">{usd(f.cost)}</text>
                </>
              )}
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/** The home page's day as a bill: it unfolds once, the first time it scrolls into view. */
export function CostRibbon() {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(1);

  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < innerHeight) return;
    let frame = requestAnimationFrame(() => setOpen(0));
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, Math.max(0, now - start) / 1100);
          setOpen(1 - (1 - t) ** 4);
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.45 },
    );
    seen.observe(el);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  const label = `${costs.map((c) => `${c.name} ${usd(c.cost)}`).join(", ")}. Total ${usd(totalCost)}.`;
  return (
    <div ref={ref} role="img" aria-label={label} className="w-full max-w-[1080px]">
      <Strip open={open} className="hidden w-full overflow-visible md:block" />
      <Strip open={open} vertical className="mx-auto block w-full max-w-[400px] overflow-visible md:hidden" />
    </div>
  );
}
