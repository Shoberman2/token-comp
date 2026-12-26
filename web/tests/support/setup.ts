import { vi } from "vitest";

// Tests sign in with a bearer token, as the iPhone app does. Outside a Next.js request there are
// no cookies, and nothing to cache in. This cache has always just run out: it loads again, and when
// that fails it gives back what it had, as Next.js does for a page it is about to keep.
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => undefined }) }));
vi.mock("next/cache", () => ({
  unstable_cache: (load: () => Promise<unknown>) => {
    let kept: { value: unknown } | null = null;
    return async () => {
      try {
        kept = { value: await load() };
      } catch (error) {
        if (!kept) throw error;
      }
      return kept.value;
    };
  },
}));
