import { cache } from "react";
import { JsonLd } from "@/components/JsonLd";
import { ProfileView } from "@/components/ProfileView";
import { PublicStats } from "@/components/PublicStats";
import { account } from "@/lib/account";
import { compact } from "@/lib/format";
import { userInsights } from "@/lib/insights";
import { isFollowingUserId } from "@/lib/social";
import { placeOf, profile } from "@/lib/store";
import { pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// The page and its title need the same person: read them once.
const read = cache((handle: string) => profile(handle));

/** Enough posted days for the first screens. The rest arrive when the profile looks again. */
const FIRST_DAYS = 90;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  try {
    const data = await read(handle);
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
  const [data, me] = await Promise.all([read(handle).catch(() => null), account()]);
  const isSelf = Boolean(me && me.id === data?.id);
  const [insights, month, isFollowing] = data?.id
    ? await Promise.all([
        userInsights(data.id),
        createServerSupabaseClient().then((db) => db && placeOf(data.id!, "month", db)).catch(() => null),
        // Null when it can't be read: the profile then loads as a whole instead of offering the wrong button.
        me && !isSelf ? isFollowingUserId(me.id, handle).catch(() => null) : false,
      ])
    : [null, null, null];
  const first = data && isFollowing !== null ? { profile: { ...data, burns: data.burns.slice(0, FIRST_DAYS) }, isFollowing, isSelf } : null;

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
        key={handle}
        handle={handle}
        first={first}
        insights={data ? <PublicStats insights={insights} monthRank={month?.rank ?? null} /> : null}
      />
    </>
  );
}
