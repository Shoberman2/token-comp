import { cache } from "react";
import { followCountsById, getUserById } from "./social";
import { profileStats } from "./store";
import { createServerSupabaseClient, getCurrentSupabaseUser } from "./supabase/server";
import type { Account } from "./types";

/**
 * Who is signed in, or null for a visitor. A layout and its page ask together, and the server is asked
 * once. Throws when it can't be known, so a member never gets the website instead (app/error.tsx).
 */
export const viewer = cache(() => getCurrentSupabaseUser());

/**
 * The signed-in person, for the portal around every page. A part that can't be read is left out:
 * someone who is signed in always gets the portal, never the website's nav.
 */
export const account = cache(async (): Promise<Account | null> => {
  const user = await viewer();
  if (!user) return null;
  const supabase = await createServerSupabaseClient();
  if (!supabase) return null;

  const [person, stats, code, teams, follows] = await Promise.all([
    getUserById(user.id, supabase).catch(() => undefined),
    profileStats(user.id, supabase).catch(() => null),
    supabase.rpc("my_join_code"),
    supabase.from("organization_members").select("organizations(name, slug)").eq("user_id", user.id),
    followCountsById(user.id, supabase).catch(() => null),
  ]);
  const counts = person ? follows : null;

  return {
    id: user.id,
    email: user.email,
    handle: person?.handle ?? "",
    displayName: person?.displayName || person?.handle || "Your account",
    company: person?.company,
    avatarUrl: person?.avatarUrl,
    bio: person?.bio,
    website: person?.website,
    defaultModel: person?.defaultModel,
    joinCode: typeof code.data === "string" && code.data ? code.data : undefined,
    ...(counts ?? { followers: 0, following: 0 }),
    knows: { stats: Boolean(stats), friends: Boolean(counts) },
    streak: stats?.streak ?? 0,
    postedToday: stats?.posted_today ?? false,
    totalTokens: Number(stats?.total_tokens ?? 0),
    rank: stats?.rank ?? null,
    teams: (teams.data ?? []).flatMap(({ organizations: team }) => (team ? [{ name: team.name, slug: team.slug }] : [])),
  };
});
