import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Geist for the generated share images (burn cards, link previews), matching the site.
// The files are in assets/fonts (SIL Open Font License, see assets/fonts/OFL.txt).
type Weight = 400 | 600 | 700 | 800 | 900;
const FILES: [Weight, string][] = [
  [400, "Geist-Regular.ttf"],
  [600, "Geist-SemiBold.ttf"],
  [700, "Geist-Bold.ttf"],
  [800, "Geist-Bold.ttf"], // Geist ships no static ExtraBold; Bold reads closest
  [900, "Geist-Black.ttf"],
];

let loaded: Promise<{ name: string; data: Buffer; weight: Weight; style: "normal" }[]> | null = null;

export function geistFonts() {
  loaded ??= Promise.all(
    FILES.map(async ([weight, file]) => ({
      name: "Geist",
      data: await readFile(join(process.cwd(), "assets/fonts", file)),
      weight,
      style: "normal" as const,
    })),
  );
  return loaded;
}
