import { everyRow } from "./insights";
import { mergeModels, normalizeModelName } from "./models";
import {
  followCounts,
  getUser,
  getUserById,
  normalizeHandle,
  PROFILE_COLUMNS,
} from "./social";
import { createPublicSupabaseClient, createServerSupabaseClient, isSupabaseConfigured } from "./supabase/server";
import type { ServerSupabaseClient } from "./supabase/server";
import type { Database } from "./supabase/types";
import type { BoardEntry, Burn, Me, Profile, Range, RankEntry, Suggestion } from "./types";
import { rangeWindowMs } from "./types";

type BurnRow = Database["public"]["Tables"]["burns"]["Row"];
type ProfileRow = Omit<Database["public"]["Tables"]["profiles"]["Row"], "join_code">;

export type NewBurn = {
  userId?: string;
  tokens: number;
  cost?: number;
  model?: string;
  imageUrl: string;
  caption?: string;
};

/* ----------------------------- Supabase helpers --------------------------- */

function rowToBurn(row: BurnRow, profile?: ProfileRow | null): Burn {
  return {
    id: row.id,
    userId: row.user_id,
    handle: profile?.handle ?? "unknown",
    displayName: profile?.display_name ?? "Unknown user",
    avatar: "",
    avatarUrl: profile?.avatar_url ?? undefined,
    company: profile?.company ?? undefined,
    tokens: Number(row.tokens),
    cost: row.cost == null ? undefined : Number(row.cost),
    model: row.model || undefined,
    imageUrl: row.image_url,
    caption: row.caption ?? undefined,
    createdAt: row.created_at,
  };
}

async function profilesById(ids: string[], supabase: ServerSupabaseClient) {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  const profiles = new Map<string, ProfileRow>();
  if (uniqueIds.length === 0) return profiles;

  const { data, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).in("id", uniqueIds);
  if (error) throw error;

  for (const profileRow of data ?? []) {
    profiles.set(profileRow.id, profileRow);
  }

  return profiles;
}

/* --------------------------------- API ------------------------------------ */

async function rowsToBurns(rows: BurnRow[], supabase: ServerSupabaseClient): Promise<Burn[]> {
  const profileMap = await profilesById(rows.map((b) => b.user_id), supabase);
  return rows.map((b) => rowToBurn(b, profileMap.get(b.user_id)));
}

/** The newest posts, from everyone or from one person. Supabase returns at most 1,000 rows, so
 * anything that adds up posts asks the database for the sum instead. */
export async function listBurns(limit = 200, client?: ServerSupabaseClient | null, userId?: string): Promise<Burn[]> {
  if (isSupabaseConfigured()) {
    const supabase = client ?? (await createServerSupabaseClient());
    if (!supabase) return [];

    let request = supabase.from("burns").select("*");
    if (userId) request = request.eq("user_id", userId);
    const { data, error } = await request.order("created_at", { ascending: false }).limit(limit);

    if (error) throw error;
    return rowsToBurns(data ?? [], supabase);
  }

  return [];
}

/** A single public burn. Burn rows and their author profiles are readable under
 * the public RLS policies, so shared links do not require an account. */
export async function getBurn(id: string, client?: ServerSupabaseClient | null): Promise<Burn | null> {
  const burnId = id.trim();
  // The database answers anything else with an error, not with "no such post".
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(burnId)) return null;

  if (isSupabaseConfigured()) {
    const supabase = client ?? (await createServerSupabaseClient());
    if (!supabase) return null;

    const { data, error } = await supabase.from("burns").select("*").eq("id", burnId).maybeSingle();
    if (error) throw error;
    if (!data) return null;

    const profileMap = await profilesById([data.user_id], supabase);
    return rowToBurn(data, profileMap.get(data.user_id));
  }

  return null;
}

export async function createBurn(
  input: NewBurn,
  client?: ServerSupabaseClient | null
): Promise<Burn> {
  const tokens = Math.max(0, Math.round(input.tokens));
  const model = normalizeModelName(input.model);

  if (isSupabaseConfigured()) {
    if (!input.userId) throw new Error("Sign in before posting a burn.");

    const supabase = client ?? (await createServerSupabaseClient());
    if (!supabase) throw new Error("Supabase is not configured.");

    const profile = await getUserById(input.userId, supabase);
    if (!profile?.id) throw new Error("Finish your profile before posting.");

    const { data: recordedModel, error: modelError } = await supabase.rpc("record_ai_model", {
      model_name: model,
    });
    if (modelError) throw modelError;

    const { data, error } = await supabase
      .from("burns")
      .insert({
        user_id: input.userId,
        tokens,
        cost: input.cost != null ? Math.max(0, input.cost) : (tokens / 1_000_000) * 6,
        model: recordedModel || model,
        image_url: input.imageUrl,
        caption: input.caption?.trim().slice(0, 180) || null,
      })
      .select("*")
      .single();

    // The day's limit, with earlier posts counted. Its message is meant for the person posting.
    if (error?.code === "22023") throw new Error(error.message);
    if (error) throw error;

    return rowToBurn(data, {
      id: profile.id,
      handle: profile.handle,
      display_name: profile.displayName,
      company: profile.company ?? null,
      avatar_url: profile.avatarUrl ?? null,
      bio: profile.bio ?? null,
      website: profile.website ?? null,
      default_model: profile.defaultModel ?? null,
      invited_by: profile.invitedBy ?? null,
      created_at: profile.createdAt,
      updated_at: profile.createdAt,
    });
  }

  throw new Error("Supabase is not configured.");
}

export async function me(handle: string, client?: ServerSupabaseClient | null): Promise<Me> {
  const h = normalizeHandle(handle);
  const p = await profile(h, client);
  return {
    handle: p.handle,
    displayName: p.displayName,
    avatarUrl: p.avatarUrl,
    streak: p.streak,
    postedToday: p.postedToday,
    posts: p.posts,
    totalTokens: p.totalTokens,
    bestDayTokens: p.bestDayTokens,
    bestDayDate: p.bestDayDate,
  };
}

function since(range: Range) {
  return range === "all" ? undefined : new Date(Date.now() - rangeWindowMs(range)).toISOString();
}

export async function leaderboard(range: Range, limit = 100, client?: ServerSupabaseClient | null): Promise<RankEntry[]> {
  const supabase = client ?? (await createServerSupabaseClient());
  if (!supabase) return [];

  const { data, error } = await supabase.rpc("leaderboard", {
    p_since: since(range),
    p_limit: limit,
  });
  if (error) throw error;

  return (data ?? []).map((row) => ({
    rank: Number(row.rank),
    handle: row.handle,
    displayName: row.display_name,
    avatar: row.avatar_url || "",
    totalTokens: Number(row.total_tokens),
    posts: Number(row.posts),
    topBurn: Number(row.top_burn),
    imageUrl: row.image_url,
    model: row.model || undefined,
    lastBurnAt: row.last_burn_at,
    streak: row.streak,
  }));
}

/** The signed-in person and everyone they follow. Those who posted nothing come last, without a rank. */
export async function friendsLeaderboard(range: Range, client: ServerSupabaseClient): Promise<BoardEntry[]> {
  const { data, error } = await client.rpc("friends_leaderboard", { p_since: since(range) });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    rank: row.rank == null ? null : Number(row.rank),
    handle: row.handle,
    displayName: row.display_name,
    avatar: row.avatar_url || "",
    totalTokens: Number(row.total_tokens),
    posts: Number(row.posts),
    lastBurnAt: row.last_burn_at,
    streak: row.streak,
    postedToday: row.posted_today,
  }));
}

/** Someone's own place among everyone, also when the list ends before them. */
export async function placeOf(userId: string, range: Range, client: ServerSupabaseClient): Promise<{ rank: number; totalTokens: number } | null> {
  const { data, error } = await client.rpc("burn_totals", { p_since: since(range) }).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data ? { rank: Number(data.rank), totalTokens: Number(data.total_tokens) } : null;
}

export async function totals(): Promise<{ burned: number; posts: number; burners: number }> {
  const supabase = createPublicSupabaseClient();
  if (!supabase) return { burned: 0, posts: 0, burners: 0 };

  const { data, error } = await supabase.rpc("site_totals");
  if (error) throw error;
  const [sum] = data;
  return { burned: Number(sum.burned), posts: Number(sum.posts), burners: Number(sum.burners) };
}

/** What each member of a team has posted in total, by user id. Members without posts are left out. */
export async function teamTotals(orgId: string, client?: ServerSupabaseClient | null): Promise<Map<string, number>> {
  const supabase = client ?? (await createServerSupabaseClient());
  if (!supabase) return new Map();

  const rows = await everyRow(
    (after) => supabase.rpc("team_totals", { p_org: orgId }).gt("user_id", after).order("user_id"),
    (row) => row.user_id,
  );
  return new Map(rows.map((row) => [row.user_id, Number(row.total_tokens)]));
}

/** The home feed: burns from people you follow, plus your own. */
export async function friendsFeed(
  handle: string,
  limit = 100,
  client?: ServerSupabaseClient | null
): Promise<{ burns: Burn[]; discover: boolean }> {
  const supabase = client ?? (await createServerSupabaseClient());
  const h = normalizeHandle(handle);
  if (supabase && h) {
    const { data, error } = await supabase.rpc("followed_burns", { p_handle: h, p_limit: limit });
    if (error) throw error;
    if (data?.length) return { burns: await rowsToBurns(data, supabase), discover: false };
  }
  return { burns: await listBurns(limit, supabase), discover: true };
}

/** People worth following, ranked by tokens burned, excluding you + who you follow. */
export async function discover(handle: string, limit = 20, client?: ServerSupabaseClient | null): Promise<Suggestion[]> {
  const supabase = client ?? (await createServerSupabaseClient());
  if (!supabase) return [];

  const { data, error } = await supabase.rpc("suggested_people", { p_handle: normalizeHandle(handle), p_limit: limit });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    handle: row.handle,
    displayName: row.display_name,
    totalTokens: Number(row.total_tokens),
    posts: Number(row.posts),
    avatarUrl: row.avatar_url,
  }));
}

export async function profileStats(userId: string, client?: ServerSupabaseClient | null) {
  const supabase = client ?? (await createServerSupabaseClient());
  if (!supabase) return null;

  const { data, error } = await supabase.rpc("profile_stats", { p_user: userId });
  if (error) throw error;
  return data[0];
}

/** The numbers come from all of someone's posts; `burns` holds their newest 1,000. */
export async function profile(handle: string, client?: ServerSupabaseClient | null): Promise<Profile> {
  const h = normalizeHandle(handle);
  const user = await getUser(h, client);
  const [burns, stats, counts] = await Promise.all([
    user?.id ? listBurns(1000, client, user.id) : [],
    user?.id ? profileStats(user.id, client) : null,
    followCounts(h, client),
  ]);

  return {
    id: user?.id,
    handle: h,
    displayName: user?.displayName || h,
    company: user?.company,
    avatarUrl: user?.avatarUrl,
    bio: user?.bio,
    website: user?.website,
    defaultModel: user?.defaultModel,
    joinCode: user?.joinCode,
    streak: stats?.streak ?? 0,
    postedToday: stats?.posted_today ?? false,
    posts: Number(stats?.posts ?? 0),
    totalTokens: Number(stats?.total_tokens ?? 0),
    bestBurn: Number(stats?.best_burn ?? 0),
    bestDayTokens: Number(stats?.best_day_tokens ?? 0),
    bestDayDate: stats?.best_day ?? undefined,
    followers: counts.followers,
    following: counts.following,
    rank: stats?.rank ?? null,
    burns,
  };
}

export async function listModels(): Promise<string[]> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (!supabase) return mergeModels([]);

    const { data, error } = await supabase
      .from("ai_models")
      .select("name")
      .order("is_base", { ascending: false })
      .order("uses_count", { ascending: false })
      .order("name", { ascending: true });

    if (error) throw error;
    return mergeModels((data ?? []).map((row) => row.name));
  }

  return mergeModels([]);
}
