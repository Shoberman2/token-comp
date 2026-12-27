import { redirect } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Ranks } from "@/components/portal/Ranks";
import { viewer } from "@/lib/account";
import { compact } from "@/lib/format";
import { pageMeta } from "@/lib/seo";
import { totals } from "@/lib/store";

export const metadata = {
  ...pageMeta({
    title: "Ranks",
    description: "See who uses the most AI coding tokens, among everyone and among your friends, synced from Claude Code, Codex, Gemini CLI and more.",
    path: "/leaderboard",
  }),
  // Ranks are for members: signed-out visitors go to sign-in, so search engines skip it.
  robots: { index: false, follow: true },
};

export default async function RanksPage() {
  if (!(await viewer())) redirect("/login?mode=sign-in&next=/leaderboard");
  const all = await totals().catch(() => null);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Ranks"
        sub={all && all.burners > 1 ? `${all.burners} people have synced ${compact(all.burned)} tokens so far` : undefined}
      />
      <Ranks />
    </div>
  );
}
