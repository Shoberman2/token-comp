import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BurnCard } from "@/components/BurnCard";
import { PageHeader } from "@/components/PageHeader";
import { ShareButton } from "@/components/ShareButton";
import { compact } from "@/lib/format";
import { getBurn } from "@/lib/store";
import { getCurrentSupabaseUser } from "@/lib/supabase/server";

type BurnPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ posted?: string }>;
};

export async function generateMetadata({ params }: BurnPageProps): Promise<Metadata> {
  const { id } = await params;
  const burn = await getBurn(id);
  if (!burn) return { title: "Burn not found" };

  const title = `${burn.displayName}'s daily burn`;
  const description = `@${burn.handle} burned ${compact(burn.tokens)} AI tokens today${burn.model ? ` with ${burn.model}` : ""}.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      images: [{ url: `/b/${id}/opengraph-image`, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`/b/${id}/opengraph-image`],
    },
  };
}

export default async function BurnPage({ params, searchParams }: BurnPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const [burn, viewer] = await Promise.all([getBurn(id), getCurrentSupabaseUser()]);
  if (!burn) notFound();

  const shareText = `@${burn.handle} burned ${compact(burn.tokens)} AI tokens today.`;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 in-data-portal:mx-0">
      {query.posted === "1" ? (
        <section className="glass lit flex flex-col gap-3 rounded-card p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-display text-lg font-bold">Your daily burn is live.</p>
            <p className="mt-1 text-sm text-fog">Share it with your people and keep the ritual going.</p>
          </div>
          <ShareButton
            path={`/b/${burn.id}`}
            title={`${burn.displayName}'s daily burn`}
            text={shareText}
            label="Share now"
            className="shrink-0 bg-bone !text-ink hover:opacity-90"
          />
        </section>
      ) : null}

      <PageHeader title="Daily Burn" sub={`Shared by @${burn.handle}`} />

      <BurnCard burn={burn} viewerId={viewer?.id} />

      {viewer ? (
        <Link href="/feed" className="btn btn-soft btn-md w-fit">
          See the feed
        </Link>
      ) : (
        <section className="flex flex-col items-center gap-3 rounded-[24px] bg-panel-2 px-6 py-8 text-center">
          <h2 className="font-display text-[22px] font-bold tracking-[-0.03em]">Your Turn</h2>
          <p className="max-w-sm text-[16px] leading-relaxed text-fog">
            Sync today&apos;s AI usage with one command, compare it with your friends, and keep your streak alive.
          </p>
          <Link href="/start" className="btn btn-primary btn-md">
            Sync your tokens
          </Link>
          <Link href="/feed" className="btn btn-quiet btn-md">
            See the feed
          </Link>
        </section>
      )}
    </div>
  );
}
