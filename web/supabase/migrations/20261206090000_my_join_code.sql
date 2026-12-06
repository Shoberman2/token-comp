-- Invite codes become private (see 20261206090100_hide_invite_codes.sql).
-- Signed-in people still need their own code for their invite link, so they
-- read it through this function instead of the profiles table.
create or replace function public.my_join_code()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select join_code from public.profiles where id = auth.uid();
$$;

revoke execute on function public.my_join_code() from public, anon;
grant execute on function public.my_join_code() to authenticated;
