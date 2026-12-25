-- Count a synced day as the day it was for the person.
-- A synced post has its own day, but streaks and best days went by the UTC date of that day's last
-- activity. For somebody in New York who works past seven in the evening that is the next day. Two
-- days then became one: the streak was too short, and the best day was two days added together.
-- A screenshot has no day of its own and still counts on its UTC date.
-- Safe to run again. No stored post changes.

-- Days in a row with a post, counting back from today, or from yesterday if today has none.
-- The time zone of a synced day is not known. It can start 14 hours before that date does in UTC and
-- end 12 hours after it, so it is taken as soon as it can have started, and the day after it is only
-- missed once it is over everywhere.
create or replace function public.burn_streak(p_user uuid)
returns integer
language sql stable security invoker set search_path = ''
as $$
  select count(*)::integer
  from (
    select day, max(day) over () as newest, max(good_until) over () as good_until, row_number() over (order by day desc) as nth
    from (
      select coalesce(b.usage_day, (b.created_at at time zone 'utc')::date) as day,
             max(coalesce(b.usage_day + time '12:00', date_trunc('day', b.created_at at time zone 'utc'))) + interval '2 days' as good_until
      from public.burns b
      where b.user_id = p_user
        and coalesce(b.usage_day - 1, (b.created_at at time zone 'utc')::date) <= (now() at time zone 'utc')::date
      group by 1
    ) posted
  ) days
  where good_until > now() at time zone 'utc'
    and day = newest - (nth::integer - 1);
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
         coalesce(bool_or(d.today), false),
         public.burn_streak(p_user),
         (select t.rank from public.burn_totals() t where t.user_id = p_user)
  from (
    select coalesce(b.usage_day, (b.created_at at time zone 'utc')::date) as day,
           count(*) as posts, sum(b.tokens) as tokens, max(b.tokens) as best_burn,
           bool_or((b.created_at at time zone 'utc')::date = (now() at time zone 'utc')::date) as today
    from public.burns b
    where b.user_id = p_user
    group by 1
  ) d;
$$;

-- profile_best_days reads this one.
create or replace view public.profile_daily_token_totals
with (security_invoker = true) as
select
  user_id,
  coalesce(usage_day, (created_at at time zone 'utc')::date) as day,
  sum(tokens)::bigint as tokens
from public.burns
group by user_id, coalesce(usage_day, (created_at at time zone 'utc')::date);
