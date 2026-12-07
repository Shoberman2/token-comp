import { MAKERS, modelMaker } from "@/lib/model-logos";

/**
 * The maker's mark for a model ("Claude Opus 5.5" shows Anthropic's), in a small rounded tile.
 * Models we have no mark for show their first letter. Decorative: the model's name is always
 * shown next to it.
 */
export function ModelLogo({ name, size = 28, className = "" }: { name: string; size?: number; className?: string }) {
  const maker = modelMaker(name);
  const mark = maker ? MAKERS[maker] : null;
  return (
    <span
      aria-hidden
      className={`inline-grid shrink-0 place-items-center rounded-[8px] bg-panel-2 text-bone ${className}`}
      style={{ width: size, height: size }}
    >
      {mark ? (
        <svg viewBox="0 0 24 24" width={Math.round(size * 0.56)} height={Math.round(size * 0.56)} fillRule="evenodd" className="fill-current">
          {mark.paths.map((d) => (
            <path key={d.slice(0, 24)} d={d} />
          ))}
        </svg>
      ) : (
        <span className="font-display font-bold leading-none" style={{ fontSize: Math.round(size * 0.44) }}>
          {name.trim().slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  );
}
