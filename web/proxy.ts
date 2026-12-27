import { after, NextResponse, type NextRequest } from "next/server";
import { track } from "@vercel/analytics/server";
import { AGENT_FILES, agentClient } from "@/lib/agent-client";
import { PORTAL_COPY, sitePage } from "@/lib/site-pages";
import { updateSession } from "@/lib/supabase/proxy";
import { APP_API_HOST, SITE_HOST, SITE_URL } from "@/lib/site";

// Only www.aitokenmaxxing.co is indexed. The same app also answers on burnt-delta.vercel.app
// (the iPhone app's API host) and preview URLs; those tell crawlers to stay away so search
// engines don't index duplicate copies of every page.
function isCanonical(host: string) {
  return host === SITE_HOST || host.startsWith("localhost") || host.startsWith("127.0.0.1");
}

// Pages the iPhone app shares. Builds up to 20261222 link to them on the API host, where a friend
// who signs up would be signed out on the real site and could not connect a computer there.
const SHARED_PAGES = /^\/(?:join|orgs\/join|u|b)\//;

function inPortal(request: NextRequest, response: NextResponse) {
  const { pathname, search } = request.nextUrl;
  let answer: NextResponse;
  if (pathname === "/") answer = NextResponse.redirect(new URL("/profile", request.url), 307);
  // `request` has the renewed session, for the page that is about to be made.
  else if (sitePage(pathname)) answer = NextResponse.rewrite(new URL(PORTAL_COPY + pathname + search, request.url), { request });
  else return response;
  for (const cookie of response.cookies.getAll()) answer.cookies.set(cookie);
  answer.headers.set("Cache-Control", "private, no-store");
  return answer;
}

export async function proxy(request: NextRequest) {
  const canonical = isCanonical(request.headers.get("host") ?? "");
  if (request.headers.get("host") === APP_API_HOST && SHARED_PAGES.test(request.nextUrl.pathname)) {
    return NextResponse.redirect(new URL(request.nextUrl.pathname + request.nextUrl.search, SITE_URL), 307);
  }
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
  const { response, signedIn } = await updateSession(request);
  // The website is for people who aren't signed in. Members go straight to the portal, and read its
  // guides and terms in there.
  const answer = signedIn ? inPortal(request, response) : response;
  if (!canonical) answer.headers.set("X-Robots-Tag", "noindex");
  return answer;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|uploads|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
