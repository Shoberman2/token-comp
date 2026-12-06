-- Keep the word list in one place. Whole words avoid matching ordinary names
-- that contain one of these strings.
create or replace function public.contains_objectionable_text(input text)
returns boolean
language sql immutable set search_path = ''
as $$
  select lower(normalize(coalesce(input, ''), NFKC)) ~
    '(^|[^a-z0-9])(fuck|fucks|fucker|fucking|shit|bullshit|bitch|nigger|nigga|faggot|kike|chink|cunt)([^a-z0-9]|$)';
$$;
revoke all on function public.contains_objectionable_text(text) from public, anon, authenticated;
grant execute on function public.contains_objectionable_text(text) to authenticated;

create or replace function burnt_private.check_burn_caption()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.caption is not distinct from old.caption then return new; end if;
  end if;
  if public.contains_objectionable_text(new.caption) then
    raise exception 'Please remove objectionable language from your caption.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function burnt_private.check_profile_name()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if public.contains_objectionable_text(new.handle) or public.contains_objectionable_text(new.display_name) then
      raise exception 'Please remove objectionable language from your handle or display name.' using errcode = '23514';
    end if;
  elsif
    (new.handle is distinct from old.handle and public.contains_objectionable_text(new.handle))
    or (new.display_name is distinct from old.display_name and public.contains_objectionable_text(new.display_name))
  then
    raise exception 'Please remove objectionable language from your handle or display name.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function burnt_private.check_burn_caption() from public, anon, authenticated;
revoke all on function burnt_private.check_profile_name() from public, anon, authenticated;

drop trigger if exists check_burn_caption on public.burns;
create trigger check_burn_caption before insert or update of caption on public.burns
  for each row execute function burnt_private.check_burn_caption();

drop trigger if exists check_profile_name on public.profiles;
create trigger check_profile_name before insert or update of handle, display_name on public.profiles
  for each row execute function burnt_private.check_profile_name();
