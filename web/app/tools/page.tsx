import Link from "next/link";
import { ToolLogo } from "@/components/ToolLogo";
import { TOOLS } from "@/lib/tools";

export const metadata = {
  title: "Supported AI Coding Tools",
  description: `aitokenmaxxing tracks token usage from ${TOOLS.length} AI coding tools: ${TOOLS.map((t) => t.name).join(", ")}.`,
  alternates: { canonical: "/tools" },
};

export default function ToolsPage() {
  return (
    <div className="flex flex-col gap-12">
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
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-panel-2 text-bone">
                <ToolLogo tool={t} size={22} />
              </span>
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
        aitokenmaxxing isn&apos;t affiliated with or endorsed by these tools or their makers. Their names and logos belong
        to their owners. <Link href="/licenses" className="underline underline-offset-4">Licenses</Link>
      </p>
    </div>
  );
}
