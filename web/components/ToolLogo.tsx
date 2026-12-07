import { TOOL_LOGOS, type Tool } from "@/lib/tools";

/** A tool's own mark in the current text color. Decorative: the tool's name is given nearby or by the caller. */
export function ToolLogo({ tool, size, className = "" }: { tool: Tool; size: number; className?: string }) {
  const paths = TOOL_LOGOS[tool.slug] ?? [];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fillRule="evenodd" className={`shrink-0 fill-current ${className}`}>
      {paths.map((d) => (
        <path key={d.slice(0, 24)} d={d} />
      ))}
    </svg>
  );
}
