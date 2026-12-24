import { vi } from "vitest";

// Tests sign in with a bearer token, as the iPhone app does. Outside a Next.js request there are
// no cookies, and nothing to cache in.
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => undefined }) }));
vi.mock("next/cache", () => ({ unstable_cache: (load: unknown) => load }));
