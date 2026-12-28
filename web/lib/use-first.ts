import { useEffect, useState } from "react";

const used = new WeakSet<object>();

/**
 * What the server sent along with a page, for its first showing only. Going back to a page brings the
 * same answer again, which may still have someone in it who has been blocked since: null then, so the
 * page asks for a new one.
 */
export function useFirst<T extends object>(first: T | null): T | null {
  const [fresh] = useState(() => (first && !used.has(first) ? first : null));
  useEffect(() => {
    if (first) used.add(first);
  }, [first]);
  return fresh;
}
