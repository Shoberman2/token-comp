import { notFound } from "next/navigation";
import { PriceBoard, weekTitle } from "@/components/PriceBoard";
import { isFinished, weekBoard, weekDates } from "@/lib/price-board";
import { pageMeta } from "@/lib/seo";

// A week's page is made the first time somebody opens it. An address asked for too early is not found,
// but looked at again after ten minutes, so the page still appears on its Monday.
export const revalidate = 600;

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ week: string }> }) {
  const { week } = await params;
  if (!isFinished(week)) return { title: "Week not found" };
  return pageMeta({
    title: `AI Coding Costs, ${weekTitle(week)}`,
    description: `What the same heavy day of AI coding cost on each model at API prices, ${weekDates(week)}, and what changed that week.`,
    path: `/prices/${week}`,
    type: "article",
  });
}

export default async function WeekPage({ params }: { params: Promise<{ week: string }> }) {
  const { week } = await params;
  if (!isFinished(week)) notFound();
  return <PriceBoard board={await weekBoard(week)} finished />;
}
