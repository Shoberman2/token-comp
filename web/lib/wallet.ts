import type { SyncDay } from "./insights";

export type WalletDay = Pick<SyncDay, "day" | "tokens" | "models">;

export const palette = [
  { paper: "#242528", ink: "#fafafa", high: "#f5f5f5", low: "#050607", mid: "#747779" },
  { paper: "#a7d5ff", ink: "#0b2339", high: "#eefaff", low: "#065598", mid: "#489de6" },
  { paper: "#a3e6ca", ink: "#0b3028", high: "#edfff3", low: "#084f45", mid: "#21ab83" },
  { paper: "#ff926d", ink: "#33190f", high: "#ffdfb0", low: "#982a0d", mid: "#f15724" },
];

export function styleIndex(name: string) {
  if (/claude|opus|sonnet|haiku|fable/i.test(name)) return 3;
  if (/gpt|codex|openai/i.test(name)) return 2;
  if (/gemini|gemma/i.test(name)) return 1;
  if (/grok|^(other|all) (models|tools)$/i.test(name)) return 0;
  return Array.from(name).reduce((n, c) => n + c.charCodeAt(0), 0) % palette.length;
}

// Splits a day into at most `max` parts, biggest first, that always add up to its total. Counts
// per model arrive separately from the total and cover only the top six, so whatever they leave
// out becomes one more part and whatever they claim beyond the total is cut.
export function splitDay(total: number, counts: { name: string; tokens: number }[], max = Infinity, other = "Other models") {
  const sums = new Map<string, number>();
  for (const { name, tokens } of counts) {
    if (tokens > 0) sums.set(name, (sums.get(name) ?? 0) + tokens);
  }
  // Ties go by name, so every app draws the same day the same way.
  const ranked = [...sums].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const named = ranked.reduce((sum, [, tokens]) => sum + tokens, 0);
  const fits = ranked.length < max || (ranked.length === max && named >= total);
  const parts = new Map<string, number>();
  let left = total;
  for (const [name, tokens] of fits ? ranked : ranked.slice(0, max - 1)) {
    const kept = Math.min(tokens, left);
    if (kept > 0) parts.set(name, kept);
    left -= kept;
  }
  if (left > 0) {
    const rest = parts.size ? other : other.replace("Other", "All");
    parts.set(rest, (parts.get(rest) ?? 0) + left);
  }
  return [...parts].sort((a, b) => b[1] - a[1]);
}

// Smaller cards sit behind the lead model.
export function walletCards(day: WalletDay) {
  return splitDay(day.tokens, day.models)
    .sort((a, b) => a[1] - b[1])
    .map(([name, tokens]) => {
      const index = styleIndex(name);
      const fraction = tokens / day.tokens;
      const layers = art[index];
      const share = fraction < 0.005 ? "<1%" : Math.round(100 * fraction) + "%";
      return {
        name,
        tokens,
        share,
        stock: palette[index],
        layers,
        faint: layers.length - Math.round(layers.length * fraction),
      };
    });
}

export type WalletCard = ReturnType<typeof walletCards>[number];

export function localDateKey(d: Date) {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join(
    "-",
  );
}

export function walletWeek(today: string) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(today + "T12:00:00");
    date.setDate(date.getDate() + i - 6);
    const format = (options: Intl.DateTimeFormatOptions) => date.toLocaleDateString("en-US", options);
    return {
      key: localDateKey(date),
      wd: format({ weekday: "short" }),
      day: date.getDate(),
      label: format({ weekday: "long", month: "long", day: "numeric" }),
      stamp: format({ month: "short", day: "numeric", year: "numeric" }),
      when: i === 6 ? "today" : i === 5 ? "yesterday" : "on " + format({ weekday: "long" }),
    };
  });
}

export const blend = (a: string, b: string, f: number) => {
  const p = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const x = p(a),
    y = p(b);
  return "rgb(" + x.map((v, i) => Math.round(v + (y[i] - v) * f)).join(",") + ")";
};
// Draw each model's folded paper construction from individual planes.
function fold(i: number) {
  const { mid, high, low } = palette[i];
  const turns = [22, 21, 18, 25][i],
    edges = [];
  const pi = Math.PI;
  const mix = (a: number[], b: number[], t: number) => a.map((v, j) => v + (b[j] - v) * t);
  const r = (n: number) => Math.round(n * 10) / 10;
  const xy = (a: number[]) => a.map(r).join(" ");
  const curve = (points: number[][], k: number) => {
    const len = points.length,
      pre = (j: number) => mix(points[j], points[(j + len - 1) % len], k),
      post = (j: number) => mix(points[j], points[(j + 1) % len], k);
    return (
      points.map((p, j) => (j === 0 ? "M" : " L") + xy(pre(j)) + " Q" + xy(p) + " " + xy(post(j))).join("") + "Z"
    );
  };
  for (let n = 0; n < turns; n++) {
    const t = n / (turns - 1);
    let points,
      corner = 0.06;
    if (i === 3) {
      const a = -2.97 + 2.45 * t;
      const origin = [150, 157];
      const pt = (x: number, y: number) => [
        origin[0] + x * Math.cos(a) - y * Math.sin(a),
        origin[1] + x * Math.sin(a) + y * Math.cos(a),
      ];
      points = [pt(14, -6), pt(107 + 16 * t, -29), pt(135 + 9 * t, 0), pt(89, 17), pt(12, 6)];
      corner = 0.075;
    } else if (i === 2) {
      const a = 0.15 + 1.68 * t;
      points = Array.from({ length: 4 }, (_, k) => {
        const u = a + (k * pi) / 2;
        return [122 + 94 * Math.cos(u), 155 - 91 * t + 43 * Math.sin(u)];
      });
      corner = 0.2;
    } else if (i === 1) {
      const a = 0.15 + pi * 1.28 * t;
      const cx = 132 + 57 * Math.cos(a),
        cy = 114 + 42 * Math.sin(a);
      const rad = 50 + 25 * t;
      points = Array.from({ length: 32 }, (_, k) => {
        const u = (2 * k * pi) / 32;
        return [
          cx + rad * (Math.cos(u) * Math.cos(a) - 0.32 * Math.sin(u) * Math.sin(a)),
          cy + rad * (Math.cos(u) * Math.sin(a) + 0.32 * Math.sin(u) * Math.cos(a)) * 0.9,
        ];
      });
      corner = 0.45;
    } else {
      const a = t * 1.2;
      points = Array.from({ length: 6 }, (_, k) => {
        const u = a + (k * pi) / 3;
        return [70 + 105 * t + 38 * Math.cos(u), 144 - 72 * t + 68 * Math.sin(u) - 18 * Math.cos(u)];
      });
      corner = 0.055;
    }
    const d = curve(points, corner);
    const light = (1 + Math.cos(pi * 2 * t + 0.95)) * 0.5;
    const face = blend(mid, high, 0.5 * light + 0.17);
    const shade = blend(low, mid, 0.61 + 0.28 * light);
    const shadow = blend(low, mid, 0.55 * t);
    const edge = blend(mid, high, 0.58 + 0.37 * light);
    edges.push({ d, face, shade, shadow, edge, dx: i === 3 ? -2.3 : 0, dy: i === 3 ? 2.1 : 3.3 });
  }
  return edges;
}

const art = palette.map((_, i) => fold(i));

/** The folded paper on a card of that color. */
export const foldArt = (index: number) => art[index];
