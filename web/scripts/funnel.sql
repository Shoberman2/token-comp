-- Sign-up funnel by weekly cohort. Read-only; run from web/:
--   supabase db query --linked -f scripts/funnel.sql -o table --agent=no
-- Each column counts people from that week's sign-ups who reached the step.
-- Judge growth work by how newer cohorts compare with older ones, not by totals.
with people as (
  select p.id, date_trunc('week', p.created_at)::date as cohort
  from public.profiles p
),
tok as (
  -- A computer connected with `npx aitokenmaxxing login` or the first sync.
  select user_id, bool_or(last_used_at::date > created_at::date) as came_back_token
  from public.sync_tokens group by user_id
),
syn as (
  select user_id, count(distinct created_at::date) as sync_create_days
  from public.burns where source = 'sync' group by user_id
),
inv as (
  -- People who signed up through someone's invite link.
  select invited_by as user_id, count(*) as invitees,
         count(*) filter (where exists (
           select 1 from public.burns b where b.user_id = p.id and b.source = 'sync'
         )) as invitees_synced
  from public.profiles p where invited_by is not null group by invited_by
)
select pe.cohort,
       count(*) as signed_up,
       count(*) filter (where tok.user_id is not null or syn.user_id is not null) as connected,
       count(*) filter (where syn.user_id is not null) as synced,
       count(*) filter (where coalesce(tok.came_back_token, false) or coalesce(syn.sync_create_days, 0) >= 2) as synced_again_later,
       count(*) filter (where inv.invitees > 0) as invited_someone,
       coalesce(sum(inv.invitees_synced), 0) as invitees_who_synced
from people pe
left join tok on tok.user_id = pe.id
left join syn on syn.user_id = pe.id
left join inv on inv.user_id = pe.id
group by pe.cohort
order by pe.cohort;
