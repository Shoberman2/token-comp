import Link from "next/link";
import { ToolTile } from "@/components/ToolLogo";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbJsonLd, pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

export const metadata = pageMeta({
  title: "Supported AI Coding Tools",
  description: `aitokenmaxxing tracks token usage from ${TOOLS.length} AI coding tools: ${TOOLS.map((t) => t.name).join(", ")}.`,
  path: "/tools",
});

export default function ToolsPage() {
  return (
    <div className="reading flex flex-col gap-12">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "AI coding tools aitokenmaxxing tracks",
            numberOfItems: TOOLS.length,
            itemListElement: TOOLS.map((t, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: t.name,
              url: `${SITE_URL}/tools/${t.slug}`,
            })),
          },
          breadcrumbJsonLd([{ name: "Supported tools", path: "/tools" }]),
        ]}
      />
      <header className="rise flex flex-col gap-4 pt-4">
        <h1 className="font-display text-[40px] font-bold leading-[1.02] tracking-[-0.035em] md:text-[56px]">
          {TOOLS.length} AI Coding Tools, One Command
        </h1>
        <p className="text-[17px] leading-relaxed text-fog">
          <code className="font-mono text-bone">npx aitokenmaxxing</code>{" "}reads the usage logs each of these tools keeps
          on your computer. Tools you don&apos;t use are skipped.
        </p>
      </header>

      <ul className="flex flex-col gap-2">
        {TOOLS.map((t) => (
          <li key={t.slug}>
            <Link
              href={`/tools/${t.slug}`}
              className="flex min-h-16 items-center gap-4 rounded-card px-4 py-3 transition hover:bg-panel-2"
            >
              <ToolTile name={t.name} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-semibold text-bone">{t.name}</span>
                <span className="block truncate text-[15px] text-fog">by {t.maker} · reads {t.where}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <p className="text-[16px] leading-relaxed text-fog">
        Not counted yet: Cursor keeps accurate usage only on its servers, Factory Droid stores one total per session
        with no dates, and chat apps like ChatGPT, claude.ai and Gemini don&apos;t store token counts on your computer.
      </p>
      <p className="text-[16px] leading-relaxed text-dim">
        aitokenmaxxing isn&apos;t affiliated with or endorsed by these tools or their makers. Their names are
        trademarks of their owners. <Link href="/licenses" className="underline underline-offset-4">Licenses</Link>
      </p>
    </div>
  );
}
