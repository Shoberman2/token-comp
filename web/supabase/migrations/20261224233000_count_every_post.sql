-- Count every post, and cap what one person can post in a day.
-- 1. The site added up the newest 1,000 posts, so older ones dropped out of ranks, totals, streaks
--    and suggestions. These functions add up all of them. They run as whoever asks, so the row
--    policies still decide which posts, people and teams count for that person.
-- 2. A screenshot could claim any number of tokens. A person's posts of one day now share the limit
--    that sync has.
-- Safe to run again. Posts that are already stored are neither checked nor changed.

/* ------------------------------ 1. Adding up ------------------------------ */

-- Everyone's total since a moment (all time without one), best first. When totals are equal, the
-- person who posted last comes first.
create or replace function public.burn_totals(p_since timestamptz default null)
returns table (rank bigint, user_id uuid, total_tokens numeric, posts bigint, last_burn_at timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select row_number() over (order by sum(b.tokens) desc, max(b.created_at) desc, b.user_id),
         b.user_id, sum(b.tokens), count(*), max(b.created_at)
  from public.burns b
  where b.created_at >= coalesce(p_since, '-infinity')
  group by b.user_id
  order by 1;
$$;

-- Days in a row (UTC) with a post, counting back from today, or from yesterday if today has none.
create or replace function public.burn_streak(p_user uuid)
returns integer
language sql stable security invoker set search_path = ''
as $$
  select count(*)::integer
  from (
    select day, max(day) over () as newest, row_number() over (order by day desc) as nth
    from (
      select distinct (b.created_at at time zone 'utc')::date as day
      from public.burns b
      where b.user_id = p_user
    ) posted
    where day <= (now() at time zone 'utc')::date
  ) days
  where newest >= (now() at time zone 'utc')::date - 1
    and day = newest - (nth::integer - 1);
$$;

-- The leaderboard. The picture and model are those of the person's biggest post in the window.
create or replace function public.leaderboard(p_since timestamptz default null, p_limit integer default 100)
returns table (
  rank bigint, handle text, display_name text, avatar_url text, total_tokens numeric, posts bigint,
  top_burn bigint, image_url text, model text, last_burn_at timestamptz, streak integer
)
language sql stable security invoker set search_path = ''
as $$
  select t.rank, p.handle, p.display_name, p.avatar_url, t.total_tokens, t.posts,
         top.tokens, top.image_url, top.model, t.last_burn_at, public.burn_streak(t.user_id)
  from (select * from public.burn_totals(p_since) order by rank limit p_limit) t
  join public.profiles p on p.id = t.user_id
  cross join lateral (
    select b.tokens, b.image_url, b.model
    from public.burns b
    where b.user_id = t.user_id and b.created_at >= coalesce(p_since, '-infinity')
    order by b.tokens desc, b.created_at desc, b.id
    limit 1
  ) top
  order by t.rank;
$$;

-- One person's numbers, always one row. The later of two equally good days is the best one.
create or replace function public.profile_stats(p_user uuid)
returns table (
  posts bigint, total_tokens numeric, best_burn bigint, best_day date, best_day_tokens numeric,
  posted_today boolean, streak integer, rank bigint
)
language sql stable security invoker set search_path = ''
as $$
  select coalesce(sum(d.posts), 0)::bigint, coalesce(sum(d.tokens), 0), coalesce(max(d.best_burn), 0),
         (array_agg(d.day order by d.tokens desc, d.day desc))[1], coalesce(max(d.tokens), 0),
         coalesce(bool_or(d.day = (now() at time zone 'utc')::date), false),
         public.burn_streak(p_user),
         (select t.rank from public.burn_totals() t where t.user_id = p_user)
  from (
    select (b.created_at at time zone 'utc')::date as day, count(*) as posts, sum(b.tokens) as tokens, max(b.tokens) as best_burn
    from public.burns b
    where b.user_id = p_user
    group by 1
  ) d;
$$;

create or replace function public.site_totals()
returns table (burned numeric, posts bigint, burners bigint)
language sql stable security invoker set search_path = ''
as $$
  select coalesce(sum(b.tokens), 0), count(*), count(distinct b.user_id) from public.burns b;
$$;

-- People this handle does not follow yet, best first, then the newest who have not posted.
create or replace function public.suggested_people(p_handle text, p_limit integer default 20)
returns table (handle text, display_name text, avatar_url text, total_tokens numeric, posts bigint)
language sql stable security invoker set search_path = ''
as $$
  select p.handle, p.display_name, p.avatar_url, coalesce(t.total_tokens, 0), coalesce(t.posts, 0)
  from public.profiles p
  left join public.burn_totals() t on t.user_id = p.id
  where p.handle <> p_handle
    and p.id not in (
      select f.following_id from public.follows f
      join public.profiles me on me.id = f.follower_id
      where me.handle = p_handle
    )
  order by t.rank nulls last, p.created_at desc, p.id
  limit p_limit;
$$;

-- The newest posts from a handle and everyone it follows.
create or replace function public.followed_burns(p_handle text, p_limit integer default 100)
returns setof public.burns
language sql stable security invoker set search_path = ''
as $$
  select b.*
  from public.burns b
  where b.user_id in (
    select p.id from public.profiles p where p.handle = p_handle
    union all
    select f.following_id from public.follows f
    join public.profiles p on p.id = f.follower_id
    where p.handle = p_handle
  )
  order by b.created_at desc, b.id
  limit p_limit;
$$;

-- What each member of a team has posted. Nothing for a private team the caller is not in.
create or replace function public.team_totals(p_org uuid)
returns table (user_id uuid, total_tokens numeric)
language sql stable security invoker set search_path = ''
as $$
  select m.user_id, sum(b.tokens)
  from public.organization_members m
  join public.burns b on b.user_id = m.user_id
  where m.org_id = p_org
  group by m.user_id;
$$;

revoke all on function public.burn_totals(timestamptz) from public, anon, authenticated;
revoke all on function public.burn_streak(uuid) from public, anon, authenticated;
revoke all on function public.leaderboard(timestamptz, integer) from public, anon, authenticated;
revoke all on function public.profile_stats(uuid) from public, anon, authenticated;
revoke all on function public.site_totals() from public, anon, authenticated;
revoke all on function public.suggested_people(text, integer) from public, anon, authenticated;
revoke all on function public.followed_burns(text, integer) from public, anon, authenticated;
revoke all on function public.team_totals(uuid) from public, anon, authenticated;
grant execute on function public.burn_totals(timestamptz) to anon, authenticated;
grant execute on function public.burn_streak(uuid) to anon, authenticated;
grant execute on function public.leaderboard(timestamptz, integer) to anon, authenticated;
grant execute on function public.profile_stats(uuid) to anon, authenticated;
grant execute on function public.site_totals() to anon, authenticated;
grant execute on function public.suggested_people(text, integer) to anon, authenticated;
grant execute on function public.followed_burns(text, integer) to anon, authenticated;
grant execute on function public.team_totals(uuid) to anon, authenticated;

/* ------------------------------- 2. Limits -------------------------------- */

-- People could date a post themselves, which decides streaks and which leaderboards it is in, and
-- rewrite a stored post, also a synced one. The site, the iPhone app and the command never do
-- either: a screenshot is one insert without a date, and sync writes through sync_usage().
revoke insert, update on public.burns from authenticated;
grant insert (id, user_id, tokens, cost, model, image_url, caption) on public.burns to authenticated;

-- Runs as its owner, so a post hidden by reports still counts towards the day.
create or replace function burnt_private.check_burn_size()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  c_max_tokens constant bigint := 100000000000; -- a day, as in sync_usage()
  v_day date := coalesce(new.usage_day, (new.created_at at time zone 'utc')::date);
  v_others numeric; -- everything else the person has that day
  v_synced bigint; -- the synced post of that day, which this may be replacing
begin
  -- One at a time per person, so posts sent together cannot all miss each other.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  select coalesce(sum(b.tokens) filter (where new.source <> 'sync' or b.source <> 'sync'), 0),
         max(b.tokens) filter (where b.source = 'sync')
    into v_others, v_synced
  from public.burns b
  where b.user_id = new.user_id and b.id <> new.id
    and coalesce(b.usage_day, (b.created_at at time zone 'utc')::date) = v_day;

  if new.source = 'sync' then
    -- Sync is never refused, because that would lose the other days sent with it. It counts up to what is left of the
    -- day: at least 1, which a post needs, and never less than it already had.
    if tg_op = 'UPDATE' then
      v_synced := old.tokens;
    end if;
    new.tokens := greatest(least(new.tokens, c_max_tokens - v_others), v_synced, 1);
    return new;
  end if;

  if new.cost > 1000000 then -- also true for Infinity and NaN
    raise exception 'Enter a cost of at most $1,000,000.' using errcode = '22023';
  end if;
  if v_others + new.tokens > c_max_tokens then
    raise exception 'That is more tokens than one person can use in a day.' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function burnt_private.check_burn_size() from public, anon, authenticated;

-- Two computers that sync at the same moment each added up a day before the other's part was saved, so one of them was
-- missing until the next sync. The second one now waits here, before it adds up.
create or replace function burnt_private.one_sync_at_a_time()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  return new;
end;
$$;
revoke all on function burnt_private.one_sync_at_a_time() from public, anon, authenticated;

drop trigger if exists one_sync_at_a_time on public.sync_contributions;
create trigger one_sync_at_a_time before insert or update on public.sync_contributions
  for each row execute function burnt_private.one_sync_at_a_time();

-- Last, because sync writes its own table before this one: changing them in the other order could deadlock with it.
drop trigger if exists check_burn_size on public.burns;
create trigger check_burn_size before insert or update of tokens, cost on public.burns
  for each row execute function burnt_private.check_burn_size();
