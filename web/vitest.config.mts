import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests call the API route handlers directly. See tests/support/supabase.ts.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/support/setup.ts"],
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "public-key",
    },
    // Each file starts its own Postgres and replays the migrations.
    maxWorkers: 3,
    hookTimeout: 60_000,
    testTimeout: 20_000,
  },
});
