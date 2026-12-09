import { Plus } from "lucide-react";
import { FAQ } from "@/lib/faq";

/** Native details/summary so it works without JavaScript and the answers stay in the HTML. */
export function Faq({ items = FAQ }: { items?: { q: string; a: string }[] }) {
  return (
    <div className="flex w-full flex-col gap-2">
      {items.map((f) => (
        <details key={f.q} className="faq group rounded-card bg-panel-2 px-5">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-left font-display text-[17px] font-semibold text-bone">
            {f.q}
            <Plus size={18} className="shrink-0 text-fog transition-transform duration-200 group-open:rotate-45" aria-hidden />
          </summary>
          <p className="pb-5 text-[16px] leading-relaxed text-fog">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
