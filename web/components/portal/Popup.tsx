"use client";

import { useId, useImperativeHandle, useRef, type ReactNode, type Ref } from "react";
import { X } from "lucide-react";

/** A pop-up with a title: a sheet from the bottom on a phone, a centered window on a computer. */
export function Popup({ ref, title, children }: { ref: Ref<HTMLDialogElement>; title: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useImperativeHandle(ref, () => dialog.current!, []);
  const id = useId();
  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current?.close();
      }}
      className="sheet bg-ink text-bone"
    >
      <div className="flex flex-col gap-6 p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          {/* Focus starts on the title, so no button wears a ring the moment it opens. */}
          <h2 id={id} tabIndex={-1} autoFocus className="font-display text-[28px] font-bold leading-tight tracking-[-0.03em] outline-none">
            {title}
          </h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="btn btn-soft btn-round -mr-1 -mt-1 shrink-0">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
