const RETURNS = ["focus", "pageshow", "visibilitychange"] as const;

/** Runs `check` whenever someone comes back to this tab. Returns how to stop. */
export function onReturn(check: () => void) {
  const seen = () => {
    if (!document.hidden) check();
  };
  for (const name of RETURNS) (name === "visibilitychange" ? document : window).addEventListener(name, seen);
  return () => {
    for (const name of RETURNS) (name === "visibilitychange" ? document : window).removeEventListener(name, seen);
  };
}
