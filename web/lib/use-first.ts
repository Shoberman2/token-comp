import { useEffect, useState } from "react";

const used = new WeakSet<object>();
let blocked = false;

/** Someone was blocked in this tab. Pages kept from before may still show them, so none is trusted again. */
export function forgetFirst() {
  blocked = true;
}

/**
 * What the server sent along with a page, for its first showing only. Going back to a page brings the
 * same answer again: null then, so the page asks for a new one.
 */
export function useFirst<T extends object>(first: T | null): T | null {
  const [fresh] = useState(() => (first && !blocked && !used.has(first) ? first : null));
  useEffect(() => {
    if (first) used.add(first);
  }, [first]);
  return fresh;
}
