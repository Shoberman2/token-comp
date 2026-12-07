import { toolLogoApproved } from "@/lib/logo-permission";
import { TOOL_LOGOS, toolByName, type Tool } from "@/lib/tools";

function hasMark(tool: Tool | undefined): boolean {
  return !!tool && toolLogoApproved(tool.slug) && (TOOL_LOGOS[tool.slug]?.length ?? 0) > 0;
}

function Initial({ name, size }: { name: string; size: number }) {
  return (
    <span className="font-display font-bold leading-none" style={{ fontSize: Math.round(size * 0.44) }}>
      {name.trim().slice(0, 1).toUpperCase()}
    </span>
  );
}

/**
 * A tool's mark in the current text color, shown only once its owner has approved it
 * (lib/logo-permission.ts). Otherwise a rounded tile with the tool's first letter. Decorative:
 * the tool's name is given nearby or by the caller.
 */
export function ToolLogo({ tool, size, className = "" }: { tool: Tool; size: number; className?: string }) {
  if (!hasMark(tool)) {
    return (
      <span
        aria-hidden
        className={`inline-grid shrink-0 place-items-center rounded-[25%] bg-panel-2 text-bone ${className}`}
        style={{ width: size, height: size }}
      >
        <Initial name={tool.name} size={size} />
      </span>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fillRule="evenodd" className={`shrink-0 fill-current ${className}`}>
      {TOOL_LOGOS[tool.slug].map((d) => (
        <path key={d.slice(0, 24)} d={d} />
      ))}
    </svg>
  );
}

/**
 * A tool by its name ("Claude Code") in the same small rounded tile as ModelLogo: its approved
 * mark, or its first letter. Decorative: the name is always shown next to it.
 */
export function ToolTile({ name, size = 28, className = "" }: { name: string; size?: number; className?: string }) {
  const tool = toolByName(name);
  return (
    <span
      aria-hidden
      className={`inline-grid shrink-0 place-items-center rounded-[8px] bg-panel-2 text-bone ${className}`}
      style={{ width: size, height: size }}
    >
      {tool && hasMark(tool) ? <ToolLogo tool={tool} size={Math.round(size * 0.56)} /> : <Initial name={name} size={size} />}
    </span>
  );
}
