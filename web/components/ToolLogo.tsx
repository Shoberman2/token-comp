import { TOOL_LOGOS, toolByName, type Tool } from "@/lib/tools";

/** A tool's own mark in the current text color. Decorative: the tool's name is given nearby or by the caller. */
export function ToolLogo({ tool, size, className = "" }: { tool: Tool; size: number; className?: string }) {
  const paths = TOOL_LOGOS[tool.slug] ?? [];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fillRule="evenodd" className={`shrink-0 fill-current ${className}`}>
      {paths.length ? paths.map((d) => (
        <path key={d.slice(0, 24)} d={d} />
      )) : (
        <>
          <rect x="1" y="1" width="22" height="22" rx="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <text x="12" y="16.5" textAnchor="middle" fontSize="13" fontWeight="600">
            {tool.name.charAt(0).toUpperCase()}
          </text>
        </>
      )}
    </svg>
  );
}

/**
 * A tool's mark by its name ("Claude Code"), in the same small rounded tile as ModelLogo. Tools we
 * have no mark for show their first letter. Decorative: the name is always shown next to it.
 */
export function ToolTile({ name, size = 28, className = "" }: { name: string; size?: number; className?: string }) {
  const tool = toolByName(name);
  return (
    <span
      aria-hidden
      className={`inline-grid shrink-0 place-items-center rounded-[8px] bg-panel-2 text-bone ${className}`}
      style={{ width: size, height: size }}
    >
      {tool && TOOL_LOGOS[tool.slug]?.length ? (
        <ToolLogo tool={tool} size={Math.round(size * 0.56)} />
      ) : (
        <span className="font-display font-bold leading-none" style={{ fontSize: Math.round(size * 0.44) }}>
          {name.trim().slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  );
}
