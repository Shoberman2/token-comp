import { Feed } from "@/components/Feed";
import { pageMeta } from "@/lib/seo";
import { NudgeBanner } from "@/components/NudgeBanner";
import { PageHeader } from "@/components/PageHeader";
import { ProductHuntBadge } from "@/components/ProductHuntBadge";

export const metadata = pageMeta({
  title: "Feed",
  description: "See daily AI token usage from the people you follow.",
  path: "/feed",
});

export default function FeedPage() {
  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-8">
      <PageHeader title="Feed" sub="Burns from people you follow" />
      <NudgeBanner />
      <Feed />
      <ProductHuntBadge />
    </div>
  );
}
