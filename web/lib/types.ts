export type Burn = {
  id: string;
  userId?: string;
  handle: string;
  displayName: string;
  avatar: string;
  avatarUrl?: string;
  company?: string;
  tokens: number;
  cost?: number;
  model?: string;
  imageUrl: string;
  caption?: string;
  createdAt: string; // ISO
};

export type Range = "day" | "week" | "month" | "all";

export type RankEntry = {
  rank: number;
  handle: string;
  displayName: string;
  avatar: string;
  totalTokens: number;
  posts: number;
  topBurn: number;
  imageUrl: string;
  model?: string;
  streak: number;
  lastBurnAt: string;
};

/** Someone on a leaderboard. Friends who posted nothing in that time have no rank. */
export type BoardEntry = Pick<RankEntry, "handle" | "displayName" | "avatar" | "totalTokens" | "streak"> & {
  rank: number | null;
  posts: number;
  lastBurnAt: string | null;
  /** Only known among friends. */
  postedToday?: boolean;
};

/** GET /api/leaderboard. `me` is the signed-in person's own place, also when it is below the list. */
export type Board = { range: Range; entries: BoardEntry[]; me: { handle: string; rank: number | null; totalTokens: number } | null };

export type Me = {
  handle: string;
  displayName?: string;
  avatarUrl?: string;
  streak: number;
  postedToday: boolean;
  posts: number;
  totalTokens: number;
  bestDayTokens: number;
  bestDayDate?: string;
};

export type User = {
  id?: string;
  handle: string;
  displayName: string;
  company?: string;
  avatarUrl?: string;
  bio?: string;
  website?: string;
  defaultModel?: string;
  joinCode?: string;
  invitedBy?: string | null;
  createdAt: string;
};

export type Profile = {
  id?: string;
  handle: string;
  displayName: string;
  company?: string;
  avatarUrl?: string;
  bio?: string;
  website?: string;
  defaultModel?: string;
  joinCode?: string;
  streak: number;
  postedToday: boolean;
  posts: number;
  totalTokens: number;
  bestBurn: number;
  bestDayTokens: number;
  bestDayDate?: string;
  followers: number;
  following: number;
  rank: number | null; // all-time rank, if any
  burns: Burn[];
};

/** The signed-in person, as the portal around every page needs them. */
export type Account = Pick<
  Profile,
  | "handle" | "displayName" | "company" | "avatarUrl" | "bio" | "website" | "defaultModel" | "joinCode"
  | "followers" | "following" | "streak" | "postedToday" | "totalTokens" | "rank"
> & {
  id: string;
  email?: string;
  teams: { name: string; slug: string }[];
  /** False when they couldn't be read, so nobody is shown a zero that isn't theirs. */
  knows: { stats: boolean; friends: boolean };
};

export type FeedItem = Burn;

export type Suggestion = {
  handle: string;
  displayName: string;
  totalTokens: number;
  posts: number;
  avatarUrl: string | null;
};

export type FollowPerson = { handle: string; displayName: string; avatarUrl: string | null };
export type FollowLists = { following: FollowPerson[]; followers: FollowPerson[] };
/** GET /api/follow: the lists, and whose they are. */
export type ViewerFollowLists = FollowLists & { viewerId: string };

export const RANGES: { key: Range; label: string; short: string }[] = [
  { key: "day", label: "24 hours", short: "24h" },
  { key: "week", label: "7 days", short: "7d" },
  { key: "month", label: "30 days", short: "30d" },
  { key: "all", label: "All time", short: "∞" },
];

export function rangeWindowMs(range: Range): number {
  switch (range) {
    case "day":
      return 24 * 60 * 60 * 1000;
    case "week":
      return 7 * 24 * 60 * 60 * 1000;
    case "month":
      return 30 * 24 * 60 * 60 * 1000;
    case "all":
      return Number.POSITIVE_INFINITY;
  }
}

/** What the feed page already has when it opens. */
export type FirstFeed = { burns: Burn[]; suggestions: Suggestion[] | null; viewerId: string | null };
