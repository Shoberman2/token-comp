import { redirect } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Ranks } from "@/components/portal/Ranks";
import { account } from "@/lib/account";
import { compact } from "@/lib/format";
import { pageMeta } from "@/lib/seo";
import { leaderboard, placeOf, totals } from "@/lib/store";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Account, Board } from "@/lib/types";

export const metadata = {
  ...pageMeta({
    title: "Ranks",
    description: "See who uses the most AI coding tokens, among everyone and among your friends, synced from Claude Code, Codex, Gemini CLI and more.",
    path: "/leaderboard",
  }),
  // Ranks are for members: signed-out visitors go to sign-in, so search engines skip it.
  robots: { index: false, follow: true },
};

/** The ranks the page opens on, so they are there at once. Null when they can't be read: the page then asks again. */
async function firstBoard(me: Account): Promise<Board | null> {
  const supabase = await createServerSupabaseClient();
  if (!supabase || !me.handle) return null;
  const [entries, place] = await Promise.all([leaderboard("week", 100, supabase), placeOf(me.id, "week", supabase)]);
  return { range: "week", entries, me: { handle: me.handle, rank: place?.rank ?? null, totalTokens: place?.totalTokens ?? 0 } };
}

export default async function RanksPage() {
  const me = await account();
  if (!me) redirect("/login?mode=sign-in&next=/leaderboard");
  const [all, week] = await Promise.all([totals().catch(() => null), firstBoard(me).catch(() => null)]);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Ranks"
        sub={all && all.burners > 1 ? `${all.burners} people have synced ${compact(all.burned)} tokens so far` : undefined}
      />
      <Ranks week={week} />
    </div>
  );
}
