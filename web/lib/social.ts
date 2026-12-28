import { createServerSupabaseClient, isSupabaseConfigured } from "./supabase/server";
import type { ServerSupabaseClient } from "./supabase/server";
import type { Database } from "./supabase/types";
import type { FollowLists, User } from "./types";

// join_code is private: only public.my_join_code() returns it, to its owner.
type ProfileRow = Omit<Database["public"]["Tables"]["profiles"]["Row"], "join_code">;

export const PROFILE_COLUMNS =
  "id, handle, display_name, company, avatar_url, bio, website, default_model, invited_by, created_at, updated_at";

export function normalizeHandle(handle: string): string {
  return handle.trim().replace(/^@+/, "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24);
}

function normalizeWebsite(value: string | null | undefined): string | null {
  const raw = value?.trim().slice(0, 200) ?? "";
  if (!raw) return null;

  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function rowToUser(row: ProfileRow): User {
  return {
    id: row.id,
    handle: row.handle,
    displayName: row.display_name,
    company: row.company ?? undefined,
    avatarUrl: row.avatar_url ?? undefined,
    bio: row.bio ?? undefined,
    website: row.website ?? undefined,
    defaultModel: row.default_model ?? undefined,
    invitedBy: row.invited_by,
    createdAt: row.created_at,
  };
}

/* ---------------------------------- users --------------------------------- */

export async function getUser(
  handle: string,
  client?: ServerSupabaseClient | null
): Promise<User | undefined> {
  const h = normalizeHandle(handle);

  if (isSupabaseConfigured()) {
    const supabase = client ?? (await createServerSupabaseClient());
    if (!supabase || !h) return undefined;

    const { data, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("handle", h).maybeSingle();
    if (error) throw error;
    return data ? rowToUser(data) : undefined;
  }

  return undefined;
}

export async function getUserById(
  id: string,
  client?: ServerSupabaseClient | null
): Promise<User | undefined> {
  if (!isSupabaseConfigured()) return undefined;

  const supabase = client ?? (await createServerSupabaseClient());
  if (!supabase) return undefined;

  const { data, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? rowToUser(data) : undefined;
}

/** Whether someone has any post yet. A failed read counts as yes: their profile offers setup too. */
export async function hasPosted(id: string, supabase: ServerSupabaseClient | null): Promise<boolean> {
  const { data } = (await supabase?.from("burns").select("id").eq("user_id", id).limit(1)) ?? {};
  return !data || data.length > 0;
}

export async function searchUsers(query: string, limit = 20, client?: ServerSupabaseClient | null): Promise<User[]> {
  const q = normalizeHandle(query);

  if (isSupabaseConfigured()) {
    const supabase = client ?? (await createServerSupabaseClient());
    if (!supabase) return [];

    let request = supabase.from("profiles").select(PROFILE_COLUMNS).limit(limit);
    if (q) request = request.or(`handle.ilike.%${q}%,display_name.ilike.%${q}%`);

    const { data, error } = await request.order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(rowToUser);
  }

  return [];
}

/** Saves the fields it is given. A field left out keeps its value; an empty one is cleared. */
export async function updateProfileForUser(
  userId: string,
  input: {
    handle: string;
    displayName: string;
    company?: string | null;
    avatarUrl?: string | null;
    bio?: string | null;
    website?: string | null;
    defaultModel?: string | null;
  },
  client?: ServerSupabaseClient | null
): Promise<User> {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase is not configured.");
  }

  const supabase = client ?? (await createServerSupabaseClient());
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data, error } = await supabase
    .from("profiles")
    .update({
      handle: normalizeHandle(input.handle),
      display_name: input.displayName.trim().slice(0, 80),
      ...(input.company !== undefined && { company: input.company?.trim().slice(0, 120) || null }),
      ...(input.avatarUrl !== undefined && { avatar_url: input.avatarUrl?.trim() || null }),
      ...(input.bio !== undefined && { bio: input.bio?.trim().slice(0, 220) || null }),
      ...(input.website !== undefined && { website: normalizeWebsite(input.website) }),
      ...(input.defaultModel !== undefined && { default_model: input.defaultModel?.trim().slice(0, 120) || null }),
    })
    .eq("id", userId)
    .select(PROFILE_COLUMNS)
    .single();

  if (error) throw error;
  return rowToUser(data);
}

/** What to tell someone whose profile could not be saved. */
export function profileSaveError(error: unknown): { message: string; status: number } {
  const message = error && typeof error === "object" && "code" in error && "message" in error
    && typeof error.message === "string" && (error.code === "23505" || error.code === "23514")
    ? error.message
    : error instanceof Error ? error.message : "Could not save profile.";
  const conflict = message.includes("duplicate") || message.includes("profiles_handle");
  return conflict ? { message: "That handle is already taken.", status: 409 } : { message, status: 400 };
}

/* --------------------------------- follows -------------------------------- */

export async function getFollowers(handle: string): Promise<string[]> {
  const h = normalizeHandle(handle);

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const user = await getUser(h);
    if (!supabase || !user?.id) return [];

    const { data, error } = await supabase.from("follows").select("follower_id").eq("following_id", user.id);
    if (error) throw error;

    const ids = (data ?? []).map((f) => f.follower_id);
    if (ids.length === 0) return [];

    const { data: profiles, error: profilesError } = await supabase
      .from("profiles")
      .select("handle")
      .in("id", ids);
    if (profilesError) throw profilesError;

    return (profiles ?? []).map((p) => p.handle);
  }

  return [];
}

export async function isFollowing(follower: string, following: string): Promise<boolean> {
  const a = normalizeHandle(follower);
  const b = normalizeHandle(following);

  if (isSupabaseConfigured()) {
    const followerUser = await getUser(a);
    if (!followerUser?.id) return false;
    return isFollowingUserId(followerUser.id, b);
  }

  return false;
}

export async function isFollowingUserId(
  followerId: string | null | undefined,
  following: string,
  client?: ServerSupabaseClient | null
): Promise<boolean> {
  if (!followerId) return false;
  const target = await getUser(following, client);
  if (!target?.id) return false;

  const supabase = client ?? (await createServerSupabaseClient());
  if (!supabase) return false;

  const { data, error } = await supabase
    .from("follows")
    .select("follower_id")
    .eq("follower_id", followerId)
    .eq("following_id", target.id)
    .maybeSingle();

  if (error) throw error;
  return Boolean(data);
}

export async function setFollow(follower: string, following: string, on: boolean): Promise<void> {
  const a = normalizeHandle(follower);
  const b = normalizeHandle(following);
  if (!a || !b || a === b) return;

  const followerUser = await getUser(a);
  if (!followerUser?.id) throw new Error("Follower not found.");
  if (!(await setFollowByUserId(followerUser.id, b, on))) throw new Error("User not found.");
}

/** Who someone follows and who follows them, newest first (at most 200 each). */
export async function followLists(userId: string, client?: ServerSupabaseClient | null): Promise<FollowLists> {
  const supabase = client ?? (await createServerSupabaseClient());
  if (!supabase) return { following: [], followers: [] };

  async function people(mine: "follower_id" | "following_id", theirs: "follower_id" | "following_id") {
    const { data: rows, error } = await supabase!
      .from("follows")
      .select("follower_id, following_id")
      .eq(mine, userId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    const ids = (rows ?? []).map((row) => row[theirs]);
    if (ids.length === 0) return [];
    const { data: profiles, error: profilesError } = await supabase!
      .from("profiles")
      .select("id, handle, display_name, avatar_url")
      .in("id", ids);
    if (profilesError) throw profilesError;
    const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
    return ids.flatMap((id) => {
      const p = byId.get(id);
      return p ? [{ handle: p.handle, displayName: p.display_name, avatarUrl: p.avatar_url }] : [];
    });
  }

  const [following, followers] = await Promise.all([
    people("follower_id", "following_id"),
    people("following_id", "follower_id"),
  ]);
  return { following, followers };
}

/** False when nobody has that handle. It is looked up once: a second look could find somebody else. */
export async function setFollowByUserId(
  followerId: string,
  following: string,
  on: boolean,
  client?: ServerSupabaseClient | null
): Promise<boolean> {
  if (!isSupabaseConfigured()) throw new Error("Supabase is not configured.");

  const target = await getUser(following, client);
  if (!target?.id) return false;
  if (target.id === followerId) return true;

  const supabase = client ?? (await createServerSupabaseClient());
  if (!supabase) throw new Error("Supabase is not configured.");

  if (on) {
    const { error } = await supabase
      .from("follows")
      .insert({ follower_id: followerId, following_id: target.id });
    if (error && error.code !== "23505") throw error;
  } else {
    const { error } = await supabase
      .from("follows")
      .delete()
      .eq("follower_id", followerId)
      .eq("following_id", target.id);
    if (error) throw error;
  }
  return true;
}

export async function followCounts(handle: string, client?: ServerSupabaseClient | null): Promise<{ followers: number; following: number }> {
  const h = normalizeHandle(handle);

  if (isSupabaseConfigured()) {
    const supabase = client ?? (await createServerSupabaseClient());
    const user = await getUser(h, supabase);
    if (!supabase || !user?.id) return { followers: 0, following: 0 };
    return followCountsById(user.id, supabase);
  }

  return { followers: 0, following: 0 };
}

export async function followCountsById(id: string, supabase: ServerSupabaseClient): Promise<{ followers: number; following: number }> {
  const [{ count: followers, error: followersError }, { count: following, error: followingError }] = await Promise.all([
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("following_id", id),
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", id),
  ]);

  if (followersError) throw followersError;
  if (followingError) throw followingError;
  return { followers: followers ?? 0, following: following ?? 0 };
}
