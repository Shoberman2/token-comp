import { Feed } from "@/components/Feed";
import { pageMeta } from "@/lib/seo";
import { NudgeBanner } from "@/components/NudgeBanner";
import { PageHeader } from "@/components/PageHeader";
import { ProductHuntBadge } from "@/components/ProductHuntBadge";
import { account } from "@/lib/account";
import { discover, friendsFeed } from "@/lib/store";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Account, FirstFeed } from "@/lib/types";

export const metadata = pageMeta({
  title: "Feed",
  description: "See daily AI token usage from the people you follow.",
  path: "/feed",
});

/** The newest posts, so they are there at once; the feed then loads the rest. Null when they can't be read. */
async function firstPosts(me: Account | null): Promise<FirstFeed | null> {
  if (me && !me.handle) return null;
  const supabase = await createServerSupabaseClient();
  if (!supabase) return null;
  const [{ burns }, suggestions] = await Promise.all([
    friendsFeed(me?.handle ?? "", 8, supabase),
    discover(me?.handle ?? "", 20, supabase).catch(() => null),
  ]);
  return { burns, suggestions, viewerId: me?.id ?? null };
}

export default async function FeedPage() {
  const me = await account();
  const signedIn = Boolean(me);
  const first = await firstPosts(me).catch(() => null);
  return (
    <div className="flex w-full flex-col gap-8">
      <PageHeader title="Feed" />
      <NudgeBanner />
      <Feed signedIn={signedIn} first={first} />
      {signedIn ? null : <ProductHuntBadge />}
    </div>
  );
}
