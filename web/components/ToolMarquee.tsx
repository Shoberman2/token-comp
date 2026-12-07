import { ToolLogo } from "@/components/ToolLogo";
import { toolLogoApproved } from "@/lib/logo-permission";
import { TOOL_LOGOS, TOOLS, type Tool } from "@/lib/tools";

/**
 * One tool in the slider: its name, or its logo once its owner has approved it
 * (lib/logo-permission.ts).
 */
function Item({ tool }: { tool: Tool }) {
  const logo = toolLogoApproved(tool.slug) && (TOOL_LOGOS[tool.slug]?.length ?? 0) > 0;
  return (
    <li className="flex shrink-0 items-center px-6 text-bone md:px-9" title={tool.name}>
      {logo ? (
        <>
          <ToolLogo tool={tool} size={48} className="h-10 w-10 md:h-12 md:w-12" />
          <span className="sr-only">{tool.name}</span>
        </>
      ) : (
        <span className="whitespace-nowrap font-display text-[22px] font-semibold tracking-[-0.02em] text-fog md:text-[26px]">
          {tool.name}
        </span>
      )}
    </li>
  );
}

/** A slow, endless row of every tool the sync reads. Pauses on hover; static for reduced motion. */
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
