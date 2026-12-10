import Link from "next/link";
import { ToolLogo } from "@/components/ToolLogo";
import { notFound } from "next/navigation";
import { CopyCommand } from "@/components/CopyCommand";
import { JsonLd } from "@/components/JsonLd";
import { RichText } from "@/components/RichText";
import { compact } from "@/lib/format";
import { guideForTool } from "@/lib/guides";
import { weekSnapshot } from "@/lib/insights";
import { breadcrumbJsonLd, faqPageJsonLd, pageMeta } from "@/lib/seo";
import { TOOL_DETAILS } from "@/lib/tool-details";
import { TOOLS, toolBySlug } from "@/lib/tools";

export function generateStaticParams() {
  return TOOLS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tool = toolBySlug(slug);
  if (!tool) return { title: "Tool not found" };
  return pageMeta({
    title: `Track Your ${tool.name} Token Usage`,
    description: `See how many tokens you burn in ${tool.name}, what it would cost at API prices, and which models you use. Compare your ${tool.name} usage with friends on aitokenmaxxing.`,
    path: `/tools/${tool.slug}`,
  });
}

export default async function ToolPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tool = toolBySlug(slug);
  if (!tool) notFound();

  const snapshot = await weekSnapshot().catch(() => null);
  const week = snapshot?.tools.find((t) => t.name === tool.name);
  const others = TOOLS.filter((t) => t.slug !== tool.slug).slice(0, 6);
  const detail = TOOL_DETAILS[tool.slug];
  const guide = guideForTool(tool.slug);

  const faq = [
    {
      q: `How do I see my ${tool.name} token usage?`,
      a: `Run npx aitokenmaxxing in a terminal. It reads ${tool.name}'s usage logs from ${tool.where} and shows your tokens, cost at API prices and models for today, the week, the month and all time, without sending anything.`,
    },
    {
      q: `How do I compare my ${tool.name} usage with friends?`,
      a: `Run npx aitokenmaxxing sync to post your daily totals to your aitokenmaxxing profile, then follow your friends. Your ${tool.name} tokens count toward the leaderboard together with every other tool you use.`,
    },
    {
      q: `Does aitokenmaxxing read my ${tool.name} prompts or code?`,
      a: "Your prompts and code stay on your computer. Syncing sends only daily totals per tool and model, the cache share, the session count and the time of the last activity. Never prompts, code, file names or project names.",
    },
  ];

  return (
    <div className="flex flex-col gap-14">
      <JsonLd
        data={[
          faqPageJsonLd(faq, `/tools/${tool.slug}`),
          breadcrumbJsonLd([
            { name: "Supported tools", path: "/tools" },
            { name: tool.name, path: `/tools/${tool.slug}` },
          ]),
        ]}
      />

      <header className="rise flex flex-col gap-5 pt-4">
        <ToolLogo tool={tool} size={44} className="text-bone" />
        <h1 className="font-display text-[40px] font-bold leading-[1.02] tracking-[-0.035em] md:text-[56px]">
          Track Your {tool.name} Token Usage
        </h1>
        <p className="text-[17px] leading-relaxed text-fog">
          See how many tokens you burn in {tool.name} by {tool.maker}, what they&apos;d cost at API prices, and how
          your usage compares with your friends.
        </p>
        <CopyCommand command="npx aitokenmaxxing" />
      </header>

      {week ? (
        <p className="text-[17px] leading-relaxed text-fog">
          This week {tool.name} made up{" "}
          <strong className="font-semibold text-bone">{Math.round(week.share * 100)}%</strong> of all tokens synced on
          aitokenmaxxing, <strong className="font-semibold text-bone">{compact(week.tokens)}</strong> in total.
        </p>
      ) : null}

      <section className="flex flex-col gap-8">
        {faq.map((f) => (
          <div key={f.q} className="flex flex-col gap-2">
            <h2 className="font-display text-2xl font-bold tracking-tight">{f.q}</h2>
            <p className="text-[16px] leading-relaxed text-fog">{f.a}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-bold tracking-tight">What It Reads</h2>
        <p className="text-[16px] leading-relaxed text-fog">
          <RichText
            text={`The command reads ${detail?.reads ?? tool.where}${
              detail?.env ? `, or wherever \`${detail.env}\` points` : ""
            }. It only reads, so nothing ${tool.name} keeps is changed.`}
          />
        </p>
        {detail?.note ? (
          <p className="text-[16px] leading-relaxed text-fog">
            <RichText text={detail.note} />
          </p>
        ) : null}
        {guide ? (
          <p className="text-[16px] leading-relaxed text-fog">
            <Link href={`/guides/${guide.slug}`} className="text-bone underline underline-offset-4">
              {guide.title}
            </Link>
          </p>
        ) : null}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-bold tracking-tight">Works With More Than {tool.name}</h2>
        <p className="text-[16px] leading-relaxed text-fog">
          The same command also counts{" "}
          {others.map((t, i) => (
            <span key={t.slug}>
              <Link href={`/tools/${t.slug}`} className="text-bone underline underline-offset-4">
                {t.name}
              </Link>
              {i < others.length - 1 ? ", " : ""}
            </span>
          ))}{" "}
          and{" "}
          <Link href="/tools" className="text-bone underline underline-offset-4">
            {TOOLS.length - 1 - others.length} more
          </Link>
          .
        </p>
      </section>

      <section className="flex flex-col items-center gap-5 rounded-[24px] bg-panel-2 px-6 py-12 text-center">
        <h2 className="font-display text-[28px] font-bold tracking-tight md:text-[36px]">See Where You Rank</h2>
        <p className="max-w-md text-[16px] leading-relaxed text-fog">
          Sync your {tool.name} usage, follow friends and climb the leaderboard.
        </p>
        <Link
          href="/login"
          className="rounded-(--radius-control) bg-bone px-6 py-3 text-[15px] font-bold text-ink transition hover:-translate-y-px hover:opacity-90"
        >
          Start burning
        </Link>
      </section>

      <p className="text-center text-[16px] leading-relaxed text-dim">
        aitokenmaxxing isn&apos;t affiliated with or endorsed by {tool.maker}. {tool.name} is a trademark of its owner.
      </p>
    </div>
  );
}
