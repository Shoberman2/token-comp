import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyCommand } from "@/components/CopyCommand";
import { Faq } from "@/components/Faq";
import { JsonLd } from "@/components/JsonLd";
import { RichText } from "@/components/RichText";
import { GUIDES, guideBySlug, plainText } from "@/lib/guides";
import { APP_ID, ORG_ID, WEBSITE_ID, breadcrumbJsonLd, faqPageJsonLd, pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { toolBySlug } from "@/lib/tools";

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guide = guideBySlug(slug);
  if (!guide) return { title: "Guide not found" };
  return {
    ...pageMeta({ title: guide.title, description: guide.description, path: `/guides/${guide.slug}`, type: "article" }),
    other: { "article:published_time": guide.published, "article:modified_time": guide.updated },
  };
}

function longDate(day: string) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guide = guideBySlug(slug);
  if (!guide) notFound();

  const path = `/guides/${guide.slug}`;
  const tool = guide.tool ? toolBySlug(guide.tool) : undefined;
  const others = GUIDES.filter((g) => g.slug !== guide.slug);

  return (
    <article className="flex flex-col gap-14">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Article",
            "@id": `${SITE_URL}${path}#article`,
            headline: guide.title,
            description: guide.description,
            abstract: plainText(guide.answer),
            url: `${SITE_URL}${path}`,
            mainEntityOfPage: `${SITE_URL}${path}`,
            datePublished: guide.published,
            dateModified: guide.updated,
            inLanguage: "en-US",
            image: `${SITE_URL}/og.png`,
            author: { "@id": ORG_ID },
            publisher: { "@id": ORG_ID },
            isPartOf: { "@id": WEBSITE_ID },
            ...(guide.command ? { mentions: { "@id": APP_ID } } : {}),
            ...(tool ? { about: { "@type": "SoftwareApplication", name: tool.name, author: { "@type": "Organization", name: tool.maker } } } : {}),
            ...(guide.sources?.length ? { citation: guide.sources.map((s) => s.href) } : {}),
          },
          breadcrumbJsonLd([
            { name: "Guides", path: "/guides" },
            { name: guide.title, path },
          ]),
          ...(guide.faq?.length ? [faqPageJsonLd(guide.faq, path)] : []),
        ]}
      />

      <header className="rise flex flex-col gap-5 pt-4">
        <nav aria-label="Breadcrumb" className="text-[16px] text-fog">
          <Link href="/guides" className="hover:text-bone">
            Guides
          </Link>
        </nav>
        <h1 className="font-display text-[40px] font-bold leading-[1.02] tracking-[-0.035em] md:text-[56px]">{guide.title}</h1>
        <p className="text-[19px] leading-relaxed text-bone">
          <RichText text={guide.answer} />
        </p>
        {guide.command ? <CopyCommand command={guide.command} /> : null}
        <p className="text-[16px] text-dim">
          Updated <time dateTime={guide.updated}>{longDate(guide.updated)}</time>
        </p>
      </header>

      {guide.sections.map((s) => (
        <section key={s.heading} className="flex flex-col gap-4">
          <h2 className="font-display text-2xl font-bold tracking-tight">{s.heading}</h2>
          {s.command ? <CopyCommand command={s.command} /> : null}
          {s.paragraphs.map((p) => (
            <p key={p.slice(0, 40)} className="text-[16px] leading-relaxed text-fog">
              <RichText text={p} />
            </p>
          ))}
        </section>
      ))}

      {guide.faq?.length ? (
        <section aria-labelledby="guide-faq" className="flex flex-col gap-6">
          <h2 id="guide-faq" className="font-display text-2xl font-bold tracking-tight">
            Questions
          </h2>
          <Faq items={guide.faq} />
        </section>
      ) : null}

      {guide.sources?.length ? (
        <section aria-labelledby="guide-sources" className="flex flex-col gap-3">
          <h2 id="guide-sources" className="font-display text-xl font-bold tracking-tight">
            Sources
          </h2>
          <ul className="flex flex-col gap-1">
            {guide.sources.map((s) => (
              <li key={s.href}>
                <a href={s.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center text-[16px] text-fog underline underline-offset-4 hover:text-bone">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="guide-more" className="flex flex-col gap-3">
        <h2 id="guide-more" className="font-display text-xl font-bold tracking-tight">
          More Guides
        </h2>
        <ul className="flex flex-col gap-1">
          {tool ? (
            <li>
              <Link href={`/tools/${tool.slug}`} className="inline-flex min-h-10 items-center text-[16px] text-fog underline underline-offset-4 hover:text-bone">
                Track your {tool.name} token usage
              </Link>
            </li>
          ) : null}
          {others.map((g) => (
            <li key={g.slug}>
              <Link href={`/guides/${g.slug}`} className="inline-flex min-h-10 items-center text-[16px] text-fog underline underline-offset-4 hover:text-bone">
                {g.title}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col items-center gap-5 rounded-[24px] bg-panel-2 px-6 py-12 text-center">
        <h2 className="font-display text-[28px] font-bold tracking-tight md:text-[36px]">See Where You Rank</h2>
        <p className="max-w-md text-[16px] leading-relaxed text-fog">
          Sync your tokens, follow friends and climb the leaderboard. Free, and never your prompts or code.
        </p>
        <Link
          href="/login"
          className="rounded-(--radius-control) bg-bone px-6 py-3 text-[15px] font-bold text-ink transition hover:-translate-y-px hover:opacity-90"
        >
          Start burning
        </Link>
      </section>
    </article>
  );
}
