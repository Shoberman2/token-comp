create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  burn_id uuid references public.burns(id) on delete cascade,
  reported_user_id uuid references public.profiles(id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  created_at timestamptz not null default now(),
  check (num_nonnulls(burn_id, reported_user_id) = 1),
  check (reported_user_id <> reporter_id)
);

create index if not exists blocks_blocked_idx on public.blocks (blocked_id);
create index if not exists reports_reporter_idx on public.reports (reporter_id);
create unique index if not exists reports_burn_reporter_idx on public.reports (burn_id, reporter_id)
  where burn_id is not null;
create unique index if not exists reports_user_reporter_idx on public.reports (reported_user_id, reporter_id)
  where reported_user_id is not null;

alter table public.blocks enable row level security;
alter table public.reports enable row level security;
revoke all on public.blocks, public.reports from public, anon, authenticated;
grant select, delete on public.blocks to authenticated;
grant insert (blocker_id, blocked_id) on public.blocks to authenticated;
grant select on public.reports to authenticated;
grant insert (reporter_id, burn_id, reported_user_id, reason) on public.reports to authenticated;

drop policy if exists own_blocks on public.blocks;
create policy own_blocks on public.blocks for select to authenticated
  using (blocker_id = (select auth.uid()));
drop policy if exists create_own_blocks on public.blocks;
create policy create_own_blocks on public.blocks for insert to authenticated
  with check (blocker_id = (select auth.uid()));
drop policy if exists delete_own_blocks on public.blocks;
create policy delete_own_blocks on public.blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

drop policy if exists own_reports on public.reports;
create policy own_reports on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()));
drop policy if exists create_own_reports on public.reports;
create policy create_own_reports on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (
      (burn_id is not null and exists (
        select 1 from public.burns b where b.id = burn_id and b.user_id <> reporter_id
      ))
      or (reported_user_id is not null and exists (
        select 1 from public.profiles p where p.id = reported_user_id
      ))
    )
  );

create schema if not exists burnt_private;

-- Count at most three rows. The unique index makes each row a distinct reporter.
-- Read current rows so concurrent reports and account deletion need no counter updates.
create or replace function burnt_private.burn_is_hidden(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(*) = 3
  from (select 1 from public.reports r where r.burn_id = target limit 3) reports;
$$;
revoke all on function burnt_private.burn_is_hidden(uuid) from public, anon, authenticated;
grant execute on function burnt_private.burn_is_hidden(uuid) to anon, authenticated;

drop policy if exists hide_reported_burns on public.burns;
create policy hide_reported_burns on public.burns as restrictive for select to anon, authenticated
  using (not burnt_private.burn_is_hidden(id));

drop policy if exists hide_blocked_burns on public.burns;
create policy hide_blocked_burns on public.burns as restrictive for select to authenticated
  using (user_id not in (
    select blocked_id from public.blocks where blocker_id = (select auth.uid())
  ));

drop policy if exists hide_blocked_profiles on public.profiles;
create policy hide_blocked_profiles on public.profiles as restrictive for select to authenticated
  using (id not in (
    select blocked_id from public.blocks where blocker_id = (select auth.uid())
  ));

-- The blocked profiles are hidden by RLS. Expose only the fields needed to unblock.
create or replace function public.my_blocked_users()
returns table (id uuid, handle text, display_name text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.handle, p.display_name
  from public.blocks b join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = (select auth.uid())
  order by b.created_at desc, b.blocked_id;
$$;
revoke all on function public.my_blocked_users() from public, anon, authenticated;
grant execute on function public.my_blocked_users() to authenticated;
