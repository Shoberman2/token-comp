"use client";

import { useEffect, useRef, useState } from "react";
import { BlockedPeople, DeleteAccount } from "../AccountSafety";
import { useTheme } from "../ThemeToggle";
import { Popup } from "./Popup";

const OPEN = "atm-settings";

/** Opens the settings from anywhere in the portal. */
export function openSettings() {
  window.dispatchEvent(new Event(OPEN));
}

export function Settings({ email }: { email?: string }) {
  const { dark, toggle } = useTheme();
  const popup = useRef<HTMLDialogElement>(null);
  // Who is blocked is asked for each time this opens.
  const [opened, setOpened] = useState(0);

  useEffect(() => {
    function open() {
      setOpened((times) => times + 1);
      popup.current?.showModal();
    }
    window.addEventListener(OPEN, open);
    return () => window.removeEventListener(OPEN, open);
  }, []);

  return (
    <Popup ref={popup} title="Settings">
      {opened ? (
        <div className="flex flex-col gap-8">
          {email ? (
            <section className="space-y-1">
              <h2 className="font-display text-xl font-bold">Your Email</h2>
              <p className="text-fog [overflow-wrap:anywhere]">{email}</p>
            </section>
          ) : null}
          <section className="space-y-3">
            <h2 className="font-display text-xl font-bold">Appearance</h2>
            <div className="grid grid-cols-2 rounded-full bg-panel-2 p-1">
              {[false, true].map((night) => (
                <button
                  key={String(night)}
                  type="button"
                  aria-pressed={dark === night}
                  onClick={() => dark !== night && toggle()}
                  className={`h-10 rounded-full text-[16px] font-semibold transition-colors ${dark === night ? "bg-bone text-ink" : "text-fog hover:text-bone"}`}
                >
                  {night ? "Dark" : "Light"}
                </button>
              ))}
            </div>
          </section>
          <BlockedPeople key={opened} />
          <DeleteAccount />
        </div>
      ) : null}
    </Popup>
  );
}
