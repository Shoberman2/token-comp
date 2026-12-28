import { useSyncExternalStore } from "react";

const never = () => () => {};

/** False on the server and in the first render in the browser, which has to match it. True from then on. */
export function useHydrated() {
  return useSyncExternalStore(never, () => true, () => false);
}
