import { ToolLogo } from "@/components/ToolLogo";
import { TOOLS, type Tool } from "@/lib/tools";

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
          {TOOLS.map((t) => (
            <Item key={t.slug} tool={t} />
          ))}
        </ul>
        <ul className="marquee-dup flex items-center" aria-hidden>
          {TOOLS.map((t) => (
            <Item key={t.slug} tool={t} />
          ))}
        </ul>
      </div>
    </div>
  );
}
