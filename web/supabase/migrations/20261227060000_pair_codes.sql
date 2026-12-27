-- Connecting a computer with one pasted command. /connect shows a signed-in person
-- `npx -y aitokenmaxxing@latest XXXXX-XXXXX`; the command trades that code for this computer's sync
-- token, so nobody goes back to the browser to approve it. The login that starts on the computer
-- (sync_codes, with its verifier) stays as it is.
--
-- A code is 10 characters of Crockford's base 32 (50 random bits), works once and lasts an hour.
-- Only its hash is stored. A used row stays for a day and points to the token it became, so the page
-- that showed the code can see that this computer connected and posted.

create table if not exists public.pair_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 hour',
  used_at timestamptz,
  token_id uuid references public.sync_tokens(id) on delete set null,
  label text check (char_length(label) between 1 and 60)
);
create index if not exists pair_codes_user_idx on public.pair_codes (user_id, created_at desc);
alter table public.pair_codes enable row level security;
revoke all on public.pair_codes from public, anon, authenticated;

-- Called by /connect for the signed-in person. The id only asks how it went; the code connects.
create or replace function public.create_pair_code()
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_bytes bytea := extensions.gen_random_bytes(10);
  v_code text := '';
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Sign in before connecting a computer.' using errcode = '28000';
  end if;

  -- Every code works for its whole hour, also after the page is reloaded or opened twice.
  delete from public.pair_codes
  where expires_at < now() and (used_at is null or used_at < now() - interval '1 day');
  perform 1 from public.profiles where id = v_user for no key update; -- one at a time, so the count holds
  if (select count(*) from public.pair_codes where user_id = v_user and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'That is a lot of commands for one hour. Use one you already copied, or try again later.' using errcode = '54000';
  end if;

  -- 32 characters, so the low five bits of a random byte pick one evenly.
  for i in 0..9 loop
    v_code := v_code || substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ', (get_byte(v_bytes, i) & 31) + 1, 1);
  end loop;

  insert into public.pair_codes (code_hash, user_id)
  values (encode(extensions.digest(v_code, 'sha256'), 'hex'), v_user)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'code', left(v_code, 5) || '-' || right(v_code, 5));
end;
$$;
revoke all on function public.create_pair_code() from public, anon, authenticated;
grant execute on function public.create_pair_code() to authenticated;

-- Called by the command. Returns this computer's sync token once.
create or replace function public.use_pair_code(p_code text, p_label text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  -- Typed from a phone: any case, with or without the dash, and O, I and L read as 0 and 1.
  v_code text := translate(regexp_replace(upper(coalesce(p_code, '')), '[^0-9A-Z]', '', 'g'), 'OIL', '011');
  v_label text := coalesce(nullif(left(btrim(coalesce(p_label, '')), 60), ''), 'Computer');
  v_pair uuid;
  v_user uuid;
  v_token text;
  v_token_id uuid;
  v_handle text;
begin
  update public.pair_codes
  set used_at = now(), label = v_label
  where code_hash = encode(extensions.digest(v_code, 'sha256'), 'hex')
    and used_at is null and expires_at > now()
  returning id, user_id into v_pair, v_user;

  if v_user is null then
    raise exception 'That code has expired or was already used. Copy a new command from aitokenmaxxing.co/connect.'
      using errcode = '28000';
  end if;

  v_token := 'btm_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.sync_tokens (user_id, token_hash, label)
  values (v_user, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_label)
  returning id into v_token_id;
  update public.pair_codes set token_id = v_token_id where id = v_pair;

  -- Tidy up past ten computers, but only ones that no longer post. A computer in use is never
  -- disconnected to make room for one whose answer may not even arrive.
  delete from public.sync_tokens
  where user_id = v_user
    and coalesce(last_used_at, created_at) < now() - interval '30 days'
    and id not in (
      select id from public.sync_tokens where user_id = v_user
      order by coalesce(last_used_at, created_at) desc limit 10
    );

  select handle into v_handle from public.profiles where id = v_user;
  return jsonb_build_object('token', v_token, 'handle', v_handle);
end;
$$;
revoke all on function public.use_pair_code(text, text) from public, anon, authenticated;
grant execute on function public.use_pair_code(text, text) to anon, authenticated;

-- What /connect shows while it waits: which computer used the code, and whether that computer has
-- posted: sync_usage marks its token, and a computer that logged out since left its days behind.
-- Null once a code ran out unused.
create or replace function public.pair_code_status(p_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'computer', p.label,
    'posted', exists (
      select 1 from public.sync_tokens t where t.id = p.token_id and t.last_used_at is not null
    ) or (p.token_id is null and exists (
      select 1 from public.sync_contributions c where c.user_id = p.user_id and c.updated_at >= p.used_at
    ))
  )
  from public.pair_codes p
  where p.id = p_id and p.user_id = auth.uid() and (p.used_at is not null or p.expires_at > now());
$$;
revoke all on function public.pair_code_status(uuid) from public, anon, authenticated;
grant execute on function public.pair_code_status(uuid) to authenticated;
