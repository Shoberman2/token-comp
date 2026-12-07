import { ProfileEditor } from "@/components/ProfileEditor";
import { UsageInsights } from "@/components/UsageInsights";
import { userInsights } from "@/lib/insights";
import { getCurrentSupabaseUser } from "@/lib/supabase/server";

export const metadata = {
  title: "Your profile · aitokenmaxxing",
  robots: { index: false },
};

export default async function ProfilePage() {
  const user = await getCurrentSupabaseUser().catch(() => null);
  const insights = user ? await userInsights(user.id) : null;
  return <ProfileEditor insights={user ? <UsageInsights insights={insights} name="You" isSelf /> : undefined} />;
}
