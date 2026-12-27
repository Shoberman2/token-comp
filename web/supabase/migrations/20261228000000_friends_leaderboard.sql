-- Ranks among friends: the signed-in person and everyone they follow. People who posted nothing in the
-- window come last without a rank, so a friend who has not synced yet can be nudged instead of missing.
create or replace function public.friends_leaderboard(p_since timestamptz default null)
returns table (
  rank bigint, handle text, display_name text, avatar_url text, total_tokens numeric, posts bigint,
  last_burn_at timestamptz, streak integer, posted_today boolean
)
language sql stable security invoker set search_path = ''
as $$
  select case when t.user_id is not null then row_number() over (order by t.rank nulls last) end,
         p.handle, p.display_name, p.avatar_url, coalesce(t.total_tokens, 0), coalesce(t.posts, 0),
         t.last_burn_at, public.burn_streak(p.id),
         exists (
           select 1 from public.burns b
           where b.user_id = p.id and (b.created_at at time zone 'utc')::date = (now() at time zone 'utc')::date
         )
  from (
    select auth.uid() as id
    union
    select f.following_id from public.follows f where f.follower_id = auth.uid()
  ) circle
  join public.profiles p on p.id = circle.id
  left join public.burn_totals(p_since) t on t.user_id = p.id
  order by t.rank nulls last, p.display_name, p.handle;
$$;

revoke all on function public.friends_leaderboard(timestamptz) from public, anon, authenticated;
grant execute on function public.friends_leaderboard(timestamptz) to authenticated;
