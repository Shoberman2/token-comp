import { Feed } from "@/components/Feed";
import { pageMeta } from "@/lib/seo";
import { NudgeBanner } from "@/components/NudgeBanner";
import { PageHeader } from "@/components/PageHeader";
import { ProductHuntBadge } from "@/components/ProductHuntBadge";
import { viewer } from "@/lib/account";

export const metadata = pageMeta({
  title: "Feed",
  description: "See daily AI token usage from the people you follow.",
  path: "/feed",
});

export default async function FeedPage() {
  const signedIn = Boolean(await viewer());
  return (
    <div className="flex w-full flex-col gap-8">
      <PageHeader title="Feed" />
      <NudgeBanner />
      <Feed signedIn={signedIn} />
      {signedIn ? null : <ProductHuntBadge />}
    </div>
  );
}
