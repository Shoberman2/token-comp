create schema if not exists burnt_private;

-- Serialize uploads with the final account deletion. Stale access tokens
-- cannot upload once the account row has been deleted.
create or replace function burnt_private.lock_storage_owner()
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from auth.users where id = (select auth.uid()) for key share;
  return found;
end;
$$;
revoke all on function burnt_private.lock_storage_owner() from public, anon, authenticated;
grant execute on function burnt_private.lock_storage_owner() to authenticated;

drop policy if exists burn_storage_live_owner_insert on storage.objects;
create policy burn_storage_live_owner_insert on storage.objects as restrictive for insert to authenticated
  with check (bucket_id not in ('avatars', 'burns') or (select burnt_private.lock_storage_owner()));

drop policy if exists burn_storage_live_owner_update on storage.objects;
create policy burn_storage_live_owner_update on storage.objects as restrictive for update to authenticated
  using (true)
  with check (bucket_id not in ('avatars', 'burns') or (select burnt_private.lock_storage_owner()));

create or replace function public.delete_my_account()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  account_id uuid := auth.uid();
begin
  if account_id is null then
    raise exception 'Sign in before deleting your account.' using errcode = '42501';
  end if;

  perform 1 from auth.users where id = account_id for update;
  if not found then return; end if;

  -- SQL only inspects storage metadata. The authenticated client removes the files.
  if exists (
    select 1 from storage.objects o
    where o.owner_id = account_id::text
       or (o.bucket_id in ('avatars', 'burns') and o.name like account_id::text || '/%')
  ) then
    raise exception 'Uploaded files must be removed before deleting the account.' using errcode = '23514';
  end if;

  delete from auth.users where id = account_id;
end;
$$;
revoke all on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
