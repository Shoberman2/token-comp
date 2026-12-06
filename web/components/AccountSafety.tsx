"use client";

import { useEffect, useRef, useState } from "react";

type BlockedUser = { id: string; handle: string; displayName: string };

export function BlockedPeople() {
  const [blocks, setBlocks] = useState<BlockedUser[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [changeError, setChangeError] = useState("");
  const [pending, setPending] = useState<string | null>(null);

  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    fetch("/api/blocks", { signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => { if (!signal.aborted) setBlocks(data.blocks); })
      .catch(() => { if (!signal.aborted) setLoadError("Could not load blocked people."); });
    return () => controller.abort();
  }, [loadAttempt]);

  async function unblock(userId: string) {
    setPending(userId);
    setChangeError("");
    try {
      const response = await fetch("/api/blocks", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      if (!response.ok) throw new Error();
      setBlocks((current) => current?.filter((person) => person.id !== userId) ?? null);
    } catch {
      setChangeError("Could not unblock this person. Try again.");
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="font-display text-xl font-bold">Blocked People</h2>
      {loadError ? (
        <p role="alert" className="text-fog">{loadError} <button type="button" onClick={() => { setLoadError(""); setLoadAttempt((attempt) => attempt + 1); }} className="min-h-11 text-bone underline">Try again</button></p>
      ) : !blocks ? (
        <p role="status" className="text-fog">Loading blocked people…</p>
      ) : blocks.length === 0 ? (
        <p className="text-fog">You haven’t blocked anyone.</p>
      ) : (
        <ul className="space-y-2">
          {blocks.map((person) => (
            <li key={person.id} className="flex items-center justify-between gap-3">
              <div className="min-w-0 break-words"><p className="font-semibold">{person.displayName}</p><p className="text-fog">@{person.handle}</p></div>
              <button type="button" disabled={pending !== null} onClick={() => void unblock(person.id)} className="min-h-11 px-2 text-bone underline disabled:opacity-50">
                {pending === person.id ? "Unblocking…" : "Unblock"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {changeError && <p role="alert" className="text-fog">{changeError}</p>}
    </section>
  );
}

export function DeleteAccount() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/account", { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error ?? "Could not delete your account. Try again.");
      }
      window.location.replace("/login");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete your account. Try again.");
      setBusy(false);
    }
  }

  return (
    <section>
      <button type="button" onClick={() => { setError(""); dialog.current?.showModal(); }} className="min-h-11 font-semibold text-bone underline underline-offset-4">
        Delete account
      </button>
      <dialog ref={dialog} aria-label="Delete account" onCancel={(event) => { if (busy) event.preventDefault(); }} className="fixed inset-0 m-auto w-[calc(100%-2.5rem)] max-w-md space-y-4 rounded-card border border-line bg-ink p-5 text-bone backdrop:bg-black/60">
        <h2 className="font-display text-xl font-bold">Delete Your Account?</h2>
        <p className="text-fog">This permanently deletes your profile, posts, and uploads. You can’t undo it.</p>
        {error && <p role="alert" className="text-fog">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" disabled={busy} onClick={() => dialog.current?.close()} className="min-h-11 px-4 text-fog">Cancel</button>
          <button type="button" disabled={busy} onClick={() => void remove()} className="min-h-11 rounded-(--radius-control) bg-bone px-4 font-semibold text-ink disabled:opacity-50">
            {busy ? "Deleting account…" : "Delete permanently"}
          </button>
        </div>
      </dialog>
    </section>
  );
}
