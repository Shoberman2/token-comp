import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import { JsonLd } from "@/components/JsonLd";
import { COMPANY_LEGAL, COMPANY_URL, SITE_URL } from "@/lib/site";
import { siteJsonLd } from "@/lib/seo";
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

const description = `Compare your AI coding token usage with friends. Sync daily totals from Claude Code, Codex, Gemini CLI and ${TOOLS.length - 3} more tools, keep your streak, and climb the leaderboard.`;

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
    "tokenmaxxing",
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

/** Applies a saved explicit theme before first paint so there is no flash. */
const themeInit = `(function(){try{var t=localStorage.getItem("burnt-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;}catch(e){}})();`;

// No nav or footer here: the website (SiteShell) and the signed-in portal (PortalShell) each bring their own.
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <JsonLd data={siteJsonLd(description)} />
        <div className="aurora" />
        <div className="grain" />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
