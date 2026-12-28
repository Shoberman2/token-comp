import Link from "next/link";
import { TokenMark } from "./Logo";
import { SiteNav } from "./SiteNav";
import { WatchVisitor } from "./WatchVisitor";
import { COMPANY_LEGAL } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

const FOOTER: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Feed", href: "/feed" },
      { label: "Ranks", href: "/leaderboard" },
      { label: "Get started", href: "/start" },
      { label: "Sign in", href: "/login?mode=sign-in" },
    ],
  },
  {
    title: "Tools",
    links: [
      ...TOOLS.slice(0, 4).map((t) => ({ label: t.name, href: `/tools/${t.slug}` })),
      { label: "All tools", href: "/tools" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Guides", href: "/guides" },
      { label: "What is tokenmaxxing?", href: "/guides/what-is-tokenmaxxing" },
      { label: "For developers", href: "/developers" },
      { label: "Compare trackers", href: "/compare" },
      { label: "Support", href: "/support" },
      { label: "npm package", href: "https://www.npmjs.com/package/aitokenmaxxing" },
      { label: "Product Hunt", href: "https://www.producthunt.com/products/burnt-2" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
      { label: "Licenses", href: "/licenses" },
    ],
  },
];

/** The public website: its nav, the page and the footer. Never around a signed-in screen (see PortalShell). */
export function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <WatchVisitor />
      <SiteNav />
      <main className="page @container/page flex-1 pt-7 md:pt-12">{children}</main>
      <footer className="page pb-[max(104px,env(safe-area-inset-bottom))] pt-24 md:pb-14 md:pt-36">
        <nav aria-label="Site" className="mx-auto grid max-w-3xl grid-cols-2 gap-x-8 gap-y-10 text-[16px] md:grid-cols-4">
          {FOOTER.map((col) => (
            <div key={col.title} className="flex flex-col gap-1">
              <h2 className="mb-1 text-[16px] font-semibold text-bone">{col.title}</h2>
              {col.links.map((l) =>
                l.href.startsWith("http") ? (
                  <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center text-fog hover:text-bone">
                    {l.label}
                  </a>
                ) : (
                  <Link key={l.href} href={l.href} className="inline-flex min-h-10 items-center text-fog hover:text-bone">
                    {l.label}
                  </Link>
                ),
              )}
            </div>
          ))}
        </nav>
        <div className="mt-14 flex items-center justify-center gap-2 text-[15px] text-fog">
          <TokenMark size={18} /> © {new Date().getFullYear()} {COMPANY_LEGAL}
        </div>
      </footer>
    </>
  );
}
