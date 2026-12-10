import { after, NextResponse, type NextRequest } from "next/server";
import { track } from "@vercel/analytics/server";
import { AGENT_FILES, agentClient } from "@/lib/agent-client";
import { updateSession } from "@/lib/supabase/proxy";
import { SITE_HOST } from "@/lib/site";

// Only www.aitokenmaxxing.co is indexed. The same app also answers on burnt-delta.vercel.app
// (the iPhone app's API host) and preview URLs; those tell crawlers to stay away so search
// engines don't index duplicate copies of every page.
function isCanonical(host: string) {
  return host === SITE_HOST || host.startsWith("localhost") || host.startsWith("127.0.0.1");
}

export async function proxy(request: NextRequest) {
  const canonical = isCanonical(request.headers.get("host") ?? "");
  if (!canonical && request.nextUrl.pathname === "/robots.txt") {
    return new NextResponse("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain" } });
  }
  // Count reads of the agent skill files (/skill.md and friends) by kind of client, after the
  // response is sent. The files are static, so this is the only place a read can be seen.
  if (canonical && process.env.VERCEL_ENV === "production" && AGENT_FILES.has(request.nextUrl.pathname)) {
    const path = request.nextUrl.pathname;
    const agent = agentClient(request.headers.get("user-agent") ?? "");
    after(() => track("Agent file read", { path, agent }, { headers: request.headers }));
  }
  const response = await updateSession(request);
  if (!canonical) response.headers.set("X-Robots-Tag", "noindex");
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|uploads|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
