import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { TokenMark } from "@/components/Logo";
import { Analytics } from "@vercel/analytics/next";
import { JsonLd } from "@/components/JsonLd";
import { COMPANY_LEGAL, COMPANY_URL, SITE_URL } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

// One font everywhere: Geist for headlines and text, Geist Mono for commands and numbers in code.
const sans = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

const mono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const description =
  "Compare your AI coding token usage with friends. Sync daily totals from Claude Code, Codex, Gemini CLI and 13 more tools, keep your streak, and climb the leaderboard.";

export const metadata: Metadata = {
  title: {
    default: "aitokenmaxxing: Track and Compare Your AI Token Usage",
    template: "%s · aitokenmaxxing",
  },
  description,
  applicationName: "aitokenmaxxing",
  authors: [{ name: COMPANY_LEGAL, url: COMPANY_URL }],
  publisher: COMPANY_LEGAL,
  metadataBase: new URL(SITE_URL),
  keywords: [
    "AI token tracker",
    "Claude Code token usage",
    "Codex token usage",
    "Gemini CLI usage",
    "AI coding leaderboard",
    "token usage stats",
  ],
  openGraph: {
    title: "aitokenmaxxing",
    description,
    type: "website",
    siteName: "aitokenmaxxing",
    url: SITE_URL,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "aitokenmaxxing: your daily AI tokens, shared" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "aitokenmaxxing",
    description,
    images: ["/og.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

const FOOTER: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Feed", href: "/feed" },
      { label: "Leaderboard", href: "/leaderboard" },
      { label: "Get started", href: "/start" },
      { label: "Sign in", href: "/login" },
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

/** Applies a saved explicit theme before first paint so there is no flash. */
const themeInit = `(function(){try{var t=localStorage.getItem("burnt-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <JsonLd
          data={[
            {
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "aitokenmaxxing",
              url: SITE_URL,
              logo: `${SITE_URL}/apple-icon.png`,
              sameAs: ["https://www.npmjs.com/package/aitokenmaxxing", "https://github.com/Shoberman2/token-comp"],
            },
            {
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "aitokenmaxxing",
              url: SITE_URL,
              description,
            },
          ]}
        />
        <div className="aurora" />
        <div className="grain" />
        <Nav />
        <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-7 md:pt-9">{children}</main>
        <footer className="mx-auto w-full max-w-5xl px-5 pb-[max(104px,env(safe-area-inset-bottom))] pt-24 md:pb-12">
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
        <Analytics />
      </body>
    </html>
  );
}
