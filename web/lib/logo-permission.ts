// Other companies' and tools' logos show only with their owner's written permission.
// Anthropic's and OpenAI's brand rules require it, and so does App Review (5.2.1). Until a
// logo is approved, its tile shows the name's first letter and the slider shows names.
// Once an owner approves, add "tool:<slug>" (web/lib/tools.ts) or "maker:<id>"
// (web/lib/model-logos.ts) here. Typing names (Claude, GPT, Codex) needs no permission.
export const APPROVED_LOGOS: ReadonlySet<string> = new Set<string>([]);

export const toolLogoApproved = (slug: string) => APPROVED_LOGOS.has(`tool:${slug}`);
export const makerLogoApproved = (maker: string) => APPROVED_LOGOS.has(`maker:${maker}`);
