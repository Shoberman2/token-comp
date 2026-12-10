import { JsonLd } from "@/components/JsonLd";
import { ProfileView } from "@/components/ProfileView";
import { UsageInsights } from "@/components/UsageInsights";
import { compact } from "@/lib/format";
import { userInsights } from "@/lib/insights";
import { getCurrentSupabaseUser } from "@/lib/supabase/server";
import { profile } from "@/lib/store";
import { pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  try {
    const data = await profile(handle);
    const title = `${data.displayName} (@${data.handle}) AI token usage`;
    const description =
      data.bio ||
      `${data.displayName} has burned ${compact(data.totalTokens)} AI tokens on aitokenmaxxing. See their streak and how many tokens they burn.`;
    return pageMeta({ title, description, path: `/u/${data.handle}`, type: "profile" });
  } catch {
    return { title: `@${handle}` };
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

  const url = data?.id ? `${SITE_URL}/u/${data.handle}` : null;

  return (
    <>
      {data && url ? (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "ProfilePage",
            url,
            mainEntity: {
              "@type": "Person",
              "@id": `${url}#person`,
              name: data.displayName,
              alternateName: `@${data.handle}`,
              identifier: data.handle,
              url,
              ...(data.avatarUrl ? { image: data.avatarUrl } : {}),
              ...(data.bio ? { description: data.bio } : {}),
              ...(data.website?.startsWith("https://") ? { sameAs: [data.website] } : {}),
            },
          }}
        />
      ) : null}
      <ProfileView
        handle={handle}
        insights={
          data ? (
            <UsageInsights insights={insights} name={data.displayName} isSelf={Boolean(viewer && viewer.id === data.id)} />
          ) : null
        }
      />
    </>
  );
}
