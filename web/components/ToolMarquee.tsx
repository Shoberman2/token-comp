import { ToolLogo } from "@/components/ToolLogo";
import { TOOL_LOGOS, TOOLS, type Tool } from "@/lib/tools";

/** Only tools with a real logo slide by; the rest are listed on /tools. */
const SHOWN = TOOLS.filter((t) => TOOL_LOGOS[t.slug]?.length);

function Item({ tool }: { tool: Tool }) {
  return (
    <li className="flex shrink-0 items-center px-7 text-bone md:px-10" title={tool.name}>
      <ToolLogo tool={tool} size={48} className="h-10 w-10 md:h-12 md:w-12" />
      <span className="sr-only">{tool.name}</span>
    </li>
  );
}

/** A slow, endless row of the logo of every tool the sync reads. Pauses on hover; static for reduced motion. */
export function ToolMarquee() {
  return (
    <div className="marquee relative w-full overflow-hidden py-4" aria-label={`Supported tools: ${TOOLS.map((t) => t.name).join(", ")}`}>
      <div className="marquee-track">
        <ul className="flex items-center">
          {SHOWN.map((t) => (
            <Item key={t.slug} tool={t} />
          ))}
        </ul>
        <ul className="marquee-dup flex items-center" aria-hidden>
          {SHOWN.map((t) => (
            <Item key={t.slug} tool={t} />
          ))}
        </ul>
      </div>
    </div>
  );
}
