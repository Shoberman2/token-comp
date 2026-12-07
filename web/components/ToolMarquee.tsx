import { TOOLS, type Tool } from "@/lib/tools";

function Item({ tool }: { tool: Tool }) {
  return (
    <li className="flex shrink-0 items-center gap-2.5 px-6 text-bone">
      {tool.icon ? (
        <svg viewBox="0 0 24 24" width={26} height={26} aria-hidden className="shrink-0 fill-current">
          <path d={tool.icon} />
        </svg>
      ) : null}
      <span className="whitespace-nowrap font-display text-xl font-bold tracking-tight">{tool.name}</span>
    </li>
  );
}

/** A slow, endless row of every tool the sync reads. Pauses on hover; static for reduced motion. */
export function ToolMarquee() {
  return (
    <div className="marquee relative w-full overflow-hidden py-2" aria-label={`Supported tools: ${TOOLS.map((t) => t.name).join(", ")}`}>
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
