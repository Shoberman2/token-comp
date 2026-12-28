"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { SUPPORT_EMAIL } from "@/lib/site";
import { forgetFirst } from "@/lib/use-first";

type Action = "report" | "block";

export function ModerationActions({
  burnId,
  userId,
  handle,
  onComplete,
}: {
  burnId?: string;
  userId: string;
  handle: string;
  onComplete: (action: Action) => void;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [action, setAction] = useState<Action>("report");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsAuth, setNeedsAuth] = useState(false);
  const reportLabel = burnId ? "Report post" : "Report profile";

  function open(next: Action) {
    setAction(next);
    setReason("");
    setError("");
    setNeedsAuth(false);
    dialog.current?.showModal();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const reporting = action === "report";
    try {
      const response = await fetch(reporting ? "/api/reports" : "/api/blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reporting ? { ...(burnId ? { burnId } : { userId }), reason } : { userId }),
      });
      if (!response.ok) {
        setNeedsAuth(response.status === 401);
        const data = await response.json().catch(() => null);
        throw new Error(data?.error ?? "Could not complete this action. Try again.");
      }
      if (!reporting) forgetFirst();
      dialog.current?.close();
      if (menu.current) menu.current.open = false;
      onComplete(action);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not complete this action. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      <details ref={menu} className="relative">
        <summary aria-label={burnId ? "Post actions" : "Profile actions"} className="grid size-11 cursor-pointer list-none place-items-center rounded-full text-xl text-fog transition hover:bg-panel-2 hover:text-bone [&::-webkit-details-marker]:hidden">
          …
        </summary>
        <div className="absolute right-0 top-full z-20 grid min-w-max gap-1 rounded-2xl bg-ink p-2 text-bone shadow-[0_1px_2px_rgba(0,0,0,0.06),0_16px_40px_-12px_rgba(0,0,0,0.3)] lit">
          <button type="button" onClick={() => open("report")} className="min-h-11 rounded-xl px-4 text-left hover:bg-panel-2">{reportLabel}</button>
          <button type="button" onClick={() => open("block")} className="min-h-11 rounded-xl px-4 text-left hover:bg-panel-2">Block @{handle}</button>
        </div>
      </details>
      <dialog ref={dialog} aria-label={action === "report" ? reportLabel : `Block @${handle}`} onCancel={(event) => { if (busy) event.preventDefault(); }} className="fixed inset-0 m-auto w-[calc(100%-2.5rem)] max-w-md rounded-[24px] bg-ink p-6 text-bone shadow-[0_24px_80px_-24px_rgba(0,0,0,0.35)] backdrop:bg-black/40">
        <form onSubmit={submit} className="grid gap-4">
          <h2 className="font-display text-xl font-bold">{action === "report" ? reportLabel : `Block @${handle}?`}</h2>
          {action === "report" ? (
            <>
              <label className="grid gap-2 text-fog">
                What happened?
                <textarea required maxLength={500} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} className="rounded-(--radius-control) bg-panel-2 p-3 text-bone outline-none focus:shadow-[0_0_0_2px_var(--ring)]" />
              </label>
              <p className="text-fog">Need help? Email <a href={`mailto:${SUPPORT_EMAIL}`} className="text-bone underline">{SUPPORT_EMAIL}</a>.</p>
            </>
          ) : <p className="text-fog">You’ll stop seeing their profile and posts. You can unblock them in your profile settings.</p>}
          {error && <p role="alert" className="text-fog">{error} {needsAuth && <Link href="/login?mode=sign-in" className="text-bone underline">Sign in</Link>}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={busy} onClick={() => dialog.current?.close()} className="btn btn-quiet btn-md">Cancel</button>
            <button type="submit" disabled={busy || (action === "report" && !reason.trim())} className="btn btn-primary btn-md">
              {busy ? "Working…" : action === "report" ? "Send report" : "Block"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
