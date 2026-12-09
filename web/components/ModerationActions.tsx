"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { SUPPORT_EMAIL } from "@/lib/site";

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
        <summary aria-label={burnId ? "Post actions" : "Profile actions"} className="grid size-11 cursor-pointer list-none place-items-center rounded-(--radius-control) text-xl text-fog hover:bg-ash [&::-webkit-details-marker]:hidden">
          …
        </summary>
        <div className="absolute right-0 top-full z-20 grid min-w-max gap-1 rounded-(--radius-control) border border-line bg-ash p-2 text-bone shadow-lg">
          <button type="button" onClick={() => open("report")} className="min-h-11 rounded-(--radius-control) px-3 text-left hover:bg-ink">{reportLabel}</button>
          <button type="button" onClick={() => open("block")} className="min-h-11 rounded-(--radius-control) px-3 text-left hover:bg-ink">Block @{handle}</button>
        </div>
      </details>
      <dialog ref={dialog} aria-label={action === "report" ? reportLabel : `Block @${handle}`} onCancel={(event) => { if (busy) event.preventDefault(); }} className="fixed inset-0 m-auto w-[calc(100%-2.5rem)] max-w-md rounded-card border border-line bg-ink p-5 text-bone backdrop:bg-black/60">
        <form onSubmit={submit} className="grid gap-4">
          <h2 className="font-display text-xl font-bold">{action === "report" ? reportLabel : `Block @${handle}?`}</h2>
          {action === "report" ? (
            <>
              <label className="grid gap-2 text-fog">
                What happened?
                <textarea required maxLength={500} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} className="rounded-(--radius-control) bg-ash p-3 text-bone" />
              </label>
              <p className="text-fog">Need help? Email <a href={`mailto:${SUPPORT_EMAIL}`} className="text-bone underline">{SUPPORT_EMAIL}</a>.</p>
            </>
          ) : <p className="text-fog">You’ll stop seeing their profile and posts. You can unblock them in your profile settings.</p>}
          {error && <p role="alert" className="text-fog">{error} {needsAuth && <Link href="/login?mode=sign-in" className="text-bone underline">Sign in</Link>}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={busy} onClick={() => dialog.current?.close()} className="min-h-11 px-4 text-fog">Cancel</button>
            <button type="submit" disabled={busy || (action === "report" && !reason.trim())} className="min-h-11 rounded-(--radius-control) bg-bone px-4 font-semibold text-ink disabled:opacity-50">
              {busy ? "Working…" : action === "report" ? "Send report" : "Block"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
