-- GitHub sign-in: new accounts made through GitHub have no `handle` or
-- `display_name` in their metadata, so the profile takes GitHub's username
-- (`user_name` / `preferred_username`), name (`full_name` / `name`) and
-- avatar instead. Email sign-ups behave exactly as before. A taken or
-- too-short handle still falls back to user_<id>; people can rename it.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  handle_input text;
  display_input text;
  company_input text;
  model_input text;
  join_input text;
  inviter_id uuid;
  avatar_input text;
begin
  -- Both the insert and confirmation triggers can match a pre-confirmed
  -- user; only ever create one profile.
  if exists (select 1 from public.profiles where id = new.id) then
    return new;
  end if;

  handle_input := public.normalize_handle(coalesce(
    nullif(new.raw_user_meta_data->>'handle', ''),
    nullif(new.raw_user_meta_data->>'user_name', ''),
    nullif(new.raw_user_meta_data->>'preferred_username', '')
  ));

  if char_length(handle_input) < 3 then
    handle_input := 'user_' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;

  -- The handle can be claimed by someone else between signup and email
  -- confirmation; fall back instead of failing the confirmation.
  if exists (select 1 from public.profiles where handle = handle_input) then
    handle_input := 'user_' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;

  display_input := nullif(trim(coalesce(
    nullif(new.raw_user_meta_data->>'display_name', ''),
    nullif(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'name', ''),
    ''
  )), '');
  if display_input is null then
    display_input := handle_input;
  end if;

  company_input := nullif(trim(coalesce(new.raw_user_meta_data->>'company', '')), '');
  model_input := nullif(trim(coalesce(new.raw_user_meta_data->>'default_model', '')), '');
  join_input := nullif(trim(coalesce(new.raw_user_meta_data->>'join_code', '')), '');
  avatar_input := nullif(trim(coalesce(new.raw_user_meta_data->>'avatar_url', '')), '');
  if avatar_input is not null and avatar_input !~ '^https://' then
    avatar_input := null;
  end if;

  if join_input is not null then
    select id into inviter_id
    from public.profiles
    where join_code = join_input
    limit 1;
  end if;

  insert into public.profiles (
    id,
    handle,
    display_name,
    company,
    default_model,
    invited_by,
    avatar_url
  )
  values (
    new.id,
    handle_input,
    left(display_input, 80),
    left(company_input, 120),
    left(model_input, 120),
    inviter_id,
    left(avatar_input, 500)
  );

  if inviter_id is not null and inviter_id <> new.id then
    insert into public.follows (follower_id, following_id)
    values
      (new.id, inviter_id),
      (inviter_id, new.id)
    on conflict do nothing;
  end if;

  return new;
end;
$$;
