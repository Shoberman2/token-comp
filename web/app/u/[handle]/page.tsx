import { ProfileView } from "@/components/ProfileView";
import { UsageInsights } from "@/components/UsageInsights";
import { compact } from "@/lib/format";
import { userInsights } from "@/lib/insights";
import { getCurrentSupabaseUser } from "@/lib/supabase/server";
import { profile } from "@/lib/store";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  try {
    const data = await profile(handle);
    const title = `${data.displayName} (@${data.handle}) AI token usage · aitokenmaxxing`;
    const description =
      data.bio ||
      `${data.displayName} has burned ${compact(data.totalTokens)} AI tokens on aitokenmaxxing. See their streak, favorite models and tools.`;
    return {
      title,
      description,
      alternates: { canonical: `/u/${data.handle}` },
      openGraph: { title, description, type: "profile" },
    };
  } catch {
    return { title: `@${handle} · aitokenmaxxing` };
  }
}

export default async function UserProfilePage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const [data, viewer] = await Promise.all([
    profile(handle).catch(() => null),
    getCurrentSupabaseUser().catch(() => null),
  ]);
  const insights = data?.id ? await userInsights(data.id) : null;

  return (
    <ProfileView
      handle={handle}
      insights={
        data ? (
          <UsageInsights insights={insights} name={data.displayName} isSelf={Boolean(viewer && viewer.id === data.id)} />
        ) : null
      }
    />
  );
}
