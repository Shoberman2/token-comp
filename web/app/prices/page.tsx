import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { PriceBoard } from "@/components/PriceBoard";
import { newestBoard } from "@/lib/price-board";
import { pageMeta } from "@/lib/seo";

export const revalidate = 600;

export const metadata = pageMeta({
  title: "AI Coding Costs By Model, Updated Weekly",
  description: "What the same heavy day of AI coding costs on each current model at API prices, with cached tokens counted. New every week, with what changed.",
  path: "/prices",
});

export default async function PricesPage() {
  const board = await newestBoard().catch((error) => {
    // On a site that is up, failing keeps the last good page. A build has no such page and goes on.
    if (process.env.NEXT_PHASE !== PHASE_PRODUCTION_BUILD) throw error;
    return null;
  });
  return <PriceBoard board={board} />;
}
