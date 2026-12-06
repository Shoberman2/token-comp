-- Token sync: `npx aitokenmaxxing sync` reads Claude Code and Codex usage on the person's computer
-- and posts one burn per day with the real totals. The command signs in with a per-computer sync
-- token, not the person's session, so it can be revoked on its own.

-- A synced burn is one row per person per day, updated in place on every sync.
alter table public.burns
  add column if not exists source text not null default 'screenshot',
  add column if not exists usage_day date,
  add column if not exists breakdown jsonb;

alter table public.burns drop constraint if exists burns_source_check;
alter table public.burns add constraint burns_source_check
  check (source in ('screenshot', 'sync'));
alter table public.burns drop constraint if exists burns_sync_day_check;
alter table public.burns add constraint burns_sync_day_check
  check ((source = 'sync') = (usage_day is not null));

create unique index if not exists burns_sync_day_idx
  on public.burns (user_id, usage_day) where source = 'sync';

-- Only a hash of each token is stored. Nobody reads this table directly: the functions below do.
create table if not exists public.sync_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  label text not null default 'Computer' check (char_length(label) between 1 and 60),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists sync_tokens_user_idx on public.sync_tokens (user_id, created_at desc);
alter table public.sync_tokens enable row level security;
revoke all on public.sync_tokens from public, anon, authenticated;

-- Creates a token for the signed-in person and returns it once. Keeps their 10 newest.
create or replace function public.create_sync_token(p_label text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_token text;
begin
  if v_user is null then
    raise exception 'Sign in before connecting a computer.' using errcode = '28000';
  end if;

  v_token := 'btm_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.sync_tokens (user_id, token_hash, label)
  values (
    v_user,
    encode(extensions.digest(v_token, 'sha256'), 'hex'),
    coalesce(nullif(left(btrim(coalesce(p_label, '')), 60), ''), 'Computer')
  );

  delete from public.sync_tokens
  where user_id = v_user
    and id not in (
      select id from public.sync_tokens where user_id = v_user order by created_at desc limit 10
    );

  return v_token;
end;
$$;
revoke all on function public.create_sync_token(text) from public, anon, authenticated;
grant execute on function public.create_sync_token(text) to authenticated;

-- Disconnects one computer (`npx aitokenmaxxing logout`).
create or replace function public.revoke_sync_token(p_token text)
returns boolean
language sql volatile security definer set search_path = ''
as $$
  with gone as (
    delete from public.sync_tokens
    where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
    returning 1
  )
  select exists (select 1 from gone);
$$;
revoke all on function public.revoke_sync_token(text) from public, anon, authenticated;
grant execute on function public.revoke_sync_token(text) to anon, authenticated;

-- Saves up to 31 days of totals for the token's owner, one burn per day.
-- Each element of p_days: { day, at, tokens, cost, model, caption, breakdown }.
-- An empty array only checks the token and returns the handle.
create or replace function public.sync_usage(p_token text, p_days jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid;
  v_handle text;
  v_item jsonb;
  v_day date;
  v_at timestamptz;
  v_tokens bigint;
  v_cost double precision;
  v_model text;
  v_new_id uuid;
  v_id uuid;
  v_inserted boolean;
  v_saved jsonb := '[]'::jsonb;
begin
  update public.sync_tokens
  set last_used_at = now()
  where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
  returning user_id into v_user;

  if v_user is null then
    raise exception 'This computer is not connected. Run: npx aitokenmaxxing login' using errcode = '28000';
  end if;

  select handle into v_handle from public.profiles where id = v_user;

  if p_days is null or jsonb_typeof(p_days) <> 'array' then
    p_days := '[]'::jsonb;
  end if;
  if jsonb_array_length(p_days) > 31 then
    raise exception 'Send at most 31 days at a time.' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_days) loop
    v_day := (v_item->>'day')::date;
    if v_day is null or v_day < current_date - 33 or v_day > current_date + 1 then
      raise exception 'Each day must be within the last month.' using errcode = '22023';
    end if;

    v_tokens := (v_item->>'tokens')::bigint;
    if v_tokens is null or v_tokens <= 0 then
      continue;
    end if;
    if v_tokens > 100000000000 then
      raise exception 'That is more tokens than one person can use in a day.' using errcode = '22023';
    end if;

    -- The time of the day's last activity, kept within the past month and never in the future.
    v_at := least(now(), greatest(now() - interval '33 days',
      coalesce((v_item->>'at')::timestamptz, now())));
    v_cost := least(greatest(coalesce((v_item->>'cost')::double precision, 0), 0), 1000000);
    v_model := left(coalesce(nullif(btrim(v_item->>'model'), ''), 'Other'), 120);
    v_new_id := gen_random_uuid();

    insert into public.burns as b
      (id, user_id, tokens, cost, model, image_url, caption, source, usage_day, breakdown, created_at)
    values (
      v_new_id, v_user, v_tokens, v_cost, v_model,
      'https://www.aitokenmaxxing.co/api/burn-card/' || v_new_id || '?v=' || v_tokens,
      left(nullif(btrim(v_item->>'caption'), ''), 180),
      'sync', v_day,
      case when jsonb_typeof(v_item->'breakdown') = 'object' then v_item->'breakdown' end,
      v_at
    )
    on conflict (user_id, usage_day) where source = 'sync' do update set
      tokens = excluded.tokens,
      cost = excluded.cost,
      model = excluded.model,
      image_url = 'https://www.aitokenmaxxing.co/api/burn-card/' || b.id || '?v=' || excluded.tokens,
      caption = excluded.caption,
      breakdown = excluded.breakdown,
      created_at = greatest(b.created_at, excluded.created_at)
    returning b.id, (b.xmax = 0) into v_id, v_inserted;

    if v_inserted then
      perform public.record_ai_model(v_model);
    end if;

    v_saved := v_saved || jsonb_build_object('day', v_day, 'id', v_id, 'tokens', v_tokens);
  end loop;

  return jsonb_build_object('handle', v_handle, 'burns', v_saved);
end;
$$;
revoke all on function public.sync_usage(text, jsonb) from public, anon, authenticated;
grant execute on function public.sync_usage(text, jsonb) to anon, authenticated;
