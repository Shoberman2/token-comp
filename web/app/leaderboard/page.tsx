import { Leaderboard } from "@/components/Leaderboard";
import { StatsStrip } from "@/components/StatsStrip";
import { PageHeader } from "@/components/PageHeader";

export const metadata = {
  title: "AI Token Leaderboard",
  description: "See who burns the most AI coding tokens today, this week, this month and all time, synced from Claude Code, Codex, Gemini CLI and more.",
  alternates: { canonical: "/leaderboard" },
};

export default function LeaderboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Leaderboard" sub="Ranked by synced tokens" />
      <StatsStrip />
      <Leaderboard />
    </div>
  );
}
