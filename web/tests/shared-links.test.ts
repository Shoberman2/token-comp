import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { proxy } from "@/proxy";

const visit = (host: string, path: string) =>
  proxy(new NextRequest(`https://${host}${path}`, { headers: { host } }));

it("sends pages shared from older app builds to the real site, so a friend signs in there", async () => {
  for (const path of ["/join/abc123", "/orgs/join/abc123", "/u/ana", "/b/some-post?from=app"]) {
    const response = await visit("burnt-delta.vercel.app", path);
    expect([response.status, response.headers.get("location")]).toEqual([307, `https://www.aitokenmaxxing.co${path}`]);
  }
});

it("leaves the app's own calls, and the real site, where they are", async () => {
  for (const path of ["/api/feed", "/api/burn-card/x", "/auth/mobile/github", "/auth/mobile/callback?code=x", "/join", "/burn"]) {
    expect((await visit("burnt-delta.vercel.app", path)).headers.get("location")).toBeNull();
  }
  expect((await visit("www.aitokenmaxxing.co", "/join/abc123")).headers.get("location")).toBeNull();
  // A path that looks like another host stays on the real site.
  const odd = await visit("burnt-delta.vercel.app", "/u//evil.example");
  expect(new URL(odd.headers.get("location")!).host).toBe("www.aitokenmaxxing.co");
});
