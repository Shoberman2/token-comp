-- Token sync, second pass (review fixes on top of 20261206130000_token_sync):
-- 1. The browser hands the command a one-time code, never the token. The command exchanges the
--    code with a PKCE-style verifier it never shared, so a code caught on its way to 127.0.0.1
--    is useless.
-- 2. Each computer's totals are kept separately and added up per day, so two computers no longer
--    overwrite each other. A computer's count for a day never goes down (Claude Code deletes
--    old logs, which would otherwise shrink past days).
-- 3. The database rebuilds every stored field from validated parts instead of trusting the API.
-- 4. Only the sync functions can write the sync columns of burns.

-- 4. Same column access as before for everything that existed; none for the sync columns.
revoke insert, update on public.burns from authenticated;
grant insert (id, user_id, tokens, cost, model, image_url, caption, created_at) on public.burns to authenticated;
grant update (id, user_id, tokens, cost, model, image_url, caption, created_at) on public.burns to authenticated;

-- 1. One-time codes.
create table if not exists public.sync_codes (
  code_hash text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  challenge text not null check (challenge ~ '^[A-Za-z0-9_-]{43}$'),
  label text not null check (char_length(label) between 1 and 60),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create index if not exists sync_codes_user_idx on public.sync_codes (user_id);
alter table public.sync_codes enable row level security;
revoke all on public.sync_codes from public, anon, authenticated;

drop function if exists public.create_sync_token(text);

-- Called by /connect for the signed-in person. Returns a code that works once, for 10 minutes.
create or replace function public.create_sync_code(p_label text, p_challenge text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_code text;
begin
  if v_user is null then
    raise exception 'Sign in before connecting a computer.' using errcode = '28000';
  end if;
  if coalesce(p_challenge, '') !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'Run npx aitokenmaxxing login again.' using errcode = '22023';
  end if;

  delete from public.sync_codes where expires_at < now();
  if (select count(*) from public.sync_codes where user_id = v_user) >= 5 then
    raise exception 'Too many computers waiting to connect. Try again in 10 minutes.' using errcode = '54000';
  end if;

  v_code := 'btc_' || encode(extensions.gen_random_bytes(16), 'hex');
  insert into public.sync_codes (code_hash, user_id, challenge, label)
  values (
    encode(extensions.digest(v_code, 'sha256'), 'hex'),
    v_user,
    p_challenge,
    coalesce(nullif(left(btrim(coalesce(p_label, '')), 60), ''), 'Computer')
  );
  return v_code;
end;
$$;
revoke all on function public.create_sync_code(text, text) from public, anon, authenticated;
grant execute on function public.create_sync_code(text, text) to authenticated;

-- Called by the command with the code and its verifier. Returns the token once.
create or replace function public.exchange_sync_code(p_code text, p_verifier text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_row public.sync_codes;
  v_token text;
  v_handle text;
begin
  delete from public.sync_codes
  where code_hash = encode(extensions.digest(coalesce(p_code, ''), 'sha256'), 'hex')
  returning * into v_row;

  if v_row.user_id is null or v_row.expires_at < now()
    or rtrim(translate(encode(extensions.digest(coalesce(p_verifier, ''), 'sha256'), 'base64'), '+/', '-_'), '=')
       <> v_row.challenge
  then
    raise exception 'That code has expired or was already used. Run npx aitokenmaxxing login again.' using errcode = '28000';
  end if;

  v_token := 'btm_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.sync_tokens (user_id, token_hash, label)
  values (v_row.user_id, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_row.label);

  delete from public.sync_tokens
  where user_id = v_row.user_id
    and id not in (
      select id from public.sync_tokens where user_id = v_row.user_id order by created_at desc limit 10
    );

  select handle into v_handle from public.profiles where id = v_row.user_id;
  return jsonb_build_object('token', v_token, 'handle', v_handle);
end;
$$;
revoke all on function public.exchange_sync_code(text, text) from public, anon, authenticated;
grant execute on function public.exchange_sync_code(text, text) to anon, authenticated;

-- 2. Each computer's totals per day.
create table if not exists public.sync_contributions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  device text not null check (char_length(device) between 1 and 80),
  day date not null,
  tokens bigint not null check (tokens > 0),
  cost double precision not null default 0,
  tools jsonb not null default '[]'::jsonb,
  models jsonb not null default '[]'::jsonb,
  cache_share double precision,
  sessions integer not null default 0,
  last_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, day, device)
);
alter table public.sync_contributions enable row level security;
revoke all on public.sync_contributions from public, anon, authenticated;

drop function if exists public.sync_usage(text, jsonb);

-- Saves up to 31 days from one computer and rebuilds each day's post from every computer.
-- p_days elements: { day, at, tools: [{name, tokens}], models: [{name, tokens, cost}],
-- cacheShare, sessions }. An empty array only checks the token and returns the handle.
create or replace function public.sync_usage(p_token text, p_device text, p_days jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid;
  v_token_id uuid;
  v_handle text;
  v_device text;
  v_item jsonb;
  v_day date;
  v_at timestamptz;
  v_tools jsonb;
  v_models jsonb;
  v_tokens bigint;
  v_cost double precision;
  v_share double precision;
  v_sessions integer;
  v_days date[] := '{}';
  v_total bigint;
  v_total_cost double precision;
  v_last timestamptz;
  v_breakdown jsonb;
  v_model text;
  v_caption text;
  v_new_id uuid;
  v_id uuid;
  v_inserted boolean;
  v_saved jsonb := '[]'::jsonb;
begin
  update public.sync_tokens
  set last_used_at = now()
  where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
  returning user_id, id into v_user, v_token_id;

  if v_user is null then
    raise exception 'This computer is not connected. Run: npx aitokenmaxxing login' using errcode = '28000';
  end if;
  select handle into v_handle from public.profiles where id = v_user;

  v_device := case
    when coalesce(p_device, '') ~ '^[A-Za-z0-9_-]{8,64}$' then p_device
    else 'token-' || v_token_id::text
  end;

  if p_days is null or jsonb_typeof(p_days) <> 'array' then
    p_days := '[]'::jsonb;
  end if;
  if jsonb_array_length(p_days) > 31 then
    raise exception 'Send at most 31 days at a time.' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_days) loop
    if jsonb_typeof(v_item) <> 'object' or coalesce(v_item->>'day', '') !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'Each day needs a date like 2026-12-06.' using errcode = '22023';
    end if;
    begin
      v_day := (v_item->>'day')::date;
    exception when others then
      raise exception 'Each day needs a date like 2026-12-06.' using errcode = '22023';
    end;
    if v_day < current_date - 33 or v_day > current_date + 1 then
      raise exception 'Each day must be within the last month.' using errcode = '22023';
    end if;

    -- Tools: only the two the command reads, summed by name.
    select coalesce(jsonb_agg(jsonb_build_object('name', name, 'tokens', tokens) order by tokens desc), '[]'::jsonb),
           coalesce(sum(tokens), 0)
      into v_tools, v_tokens
    from (
      select t->>'name' as name, sum((t->>'tokens')::bigint) as tokens
      from jsonb_array_elements(case when jsonb_typeof(v_item->'tools') = 'array' then v_item->'tools' else '[]'::jsonb end) t
      where jsonb_typeof(t) = 'object'
        and t->>'name' in ('Claude Code', 'Codex')
        and coalesce(t->>'tokens', '') ~ '^\d{1,12}$'
      group by 1
    ) x
    where tokens > 0;

    if v_tokens <= 0 then
      continue;
    end if;
    if v_tokens > 100000000000 then
      raise exception 'That is more tokens than one person can use in a day.' using errcode = '22023';
    end if;

    -- Models: names up to 120 characters, the 6 biggest.
    select coalesce(jsonb_agg(jsonb_build_object('name', name, 'tokens', tokens, 'cost', cost) order by tokens desc), '[]'::jsonb),
           coalesce(sum(cost), 0)
      into v_models, v_cost
    from (
      select left(btrim(t->>'name'), 120) as name,
             sum((t->>'tokens')::bigint) as tokens,
             round(sum(case when coalesce(t->>'cost', '') ~ '^\d{1,7}(\.\d{1,6})?$' then (t->>'cost')::numeric else 0 end), 2)::double precision as cost
      from (
        select t from jsonb_array_elements(case when jsonb_typeof(v_item->'models') = 'array' then v_item->'models' else '[]'::jsonb end) t
        limit 50
      ) m
      where jsonb_typeof(t) = 'object'
        and jsonb_typeof(t->'name') = 'string'
        and btrim(t->>'name') <> ''
        and coalesce(t->>'tokens', '') ~ '^\d{1,12}$'
      group by 1
      order by 2 desc
      limit 6
    ) x
    where tokens > 0;

    v_share := case
      when jsonb_typeof(v_item->'cacheShare') = 'number' and (v_item->>'cacheShare')::double precision between 0 and 1
      then (v_item->>'cacheShare')::double precision
    end;
    v_sessions := case when coalesce(v_item->>'sessions', '') ~ '^\d{1,6}$' then (v_item->>'sessions')::integer else 0 end;
    v_at := now();
    if coalesce(v_item->>'at', '') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})$' then
      begin
        v_at := (v_item->>'at')::timestamptz;
      exception when others then
        v_at := now();
      end;
    end if;
    v_at := least(now(), greatest(now() - interval '33 days', v_at));

    -- A computer's count for a day only goes up.
    insert into public.sync_contributions as c
      (user_id, device, day, tokens, cost, tools, models, cache_share, sessions, last_at)
    values (v_user, v_device, v_day, v_tokens, v_cost, v_tools, v_models, v_share, v_sessions, v_at)
    on conflict (user_id, day, device) do update set
      tokens = excluded.tokens,
      cost = excluded.cost,
      tools = excluded.tools,
      models = excluded.models,
      cache_share = excluded.cache_share,
      sessions = excluded.sessions,
      last_at = greatest(c.last_at, excluded.last_at),
      updated_at = now()
    where excluded.tokens >= c.tokens;

    v_days := array_append(v_days, v_day);
  end loop;

  -- Rebuild each touched day's post from every computer's totals.
  foreach v_day in array (select coalesce(array_agg(distinct d), '{}') from unnest(v_days) d) loop
    select sum(tokens), sum(cost), max(last_at),
           jsonb_build_object(
             'tools', (
               select coalesce(jsonb_agg(jsonb_build_object('name', n, 'tokens', s) order by s desc), '[]'::jsonb)
               from (
                 select t->>'name' n, sum((t->>'tokens')::bigint) s
                 from public.sync_contributions c2 cross join jsonb_array_elements(c2.tools) t
                 where c2.user_id = v_user and c2.day = v_day
                 group by 1
               ) x
             ),
             'models', (
               select coalesce(jsonb_agg(jsonb_build_object('name', n, 'tokens', s, 'cost', k) order by s desc), '[]'::jsonb)
               from (
                 select t->>'name' n, sum((t->>'tokens')::bigint) s, round(sum((t->>'cost')::numeric), 2)::double precision k
                 from public.sync_contributions c2 cross join jsonb_array_elements(c2.models) t
                 where c2.user_id = v_user and c2.day = v_day
                 group by 1
                 order by 2 desc
                 limit 6
               ) x
             ),
             'cacheShare', round((sum(cache_share * tokens) filter (where cache_share is not null)
                                  / nullif(sum(tokens) filter (where cache_share is not null), 0))::numeric, 3),
             'sessions', sum(sessions),
             'computers', count(*)
           )
      into v_total, v_total_cost, v_last, v_breakdown
    from public.sync_contributions
    where user_id = v_user and day = v_day;

    v_model := coalesce(v_breakdown->'models'->0->>'name', v_breakdown->'tools'->0->>'name', 'Other');
    select 'Synced from ' || string_agg(t->>'name', ' + ') || ' · npx aitokenmaxxing'
      into v_caption
    from jsonb_array_elements(v_breakdown->'tools') t;
    v_new_id := gen_random_uuid();

    insert into public.burns as b
      (id, user_id, tokens, cost, model, image_url, caption, source, usage_day, breakdown, created_at)
    values (
      v_new_id, v_user, v_total, round(v_total_cost::numeric, 2)::double precision, left(v_model, 120),
      'https://www.aitokenmaxxing.co/api/burn-card/' || v_new_id || '?v=' || left(md5(v_breakdown::text), 10),
      v_caption, 'sync', v_day, v_breakdown, v_last
    )
    on conflict (user_id, usage_day) where source = 'sync' do update set
      tokens = excluded.tokens,
      cost = excluded.cost,
      model = excluded.model,
      image_url = 'https://www.aitokenmaxxing.co/api/burn-card/' || b.id || '?v=' || left(md5(excluded.breakdown::text), 10),
      caption = excluded.caption,
      breakdown = excluded.breakdown,
      created_at = greatest(b.created_at, excluded.created_at)
    returning b.id, (b.xmax = 0) into v_id, v_inserted;

    if v_inserted then
      perform public.record_ai_model(left(v_model, 120));
    end if;

    v_saved := v_saved || jsonb_build_object('day', v_day, 'id', v_id, 'tokens', v_total);
  end loop;

  return jsonb_build_object('handle', v_handle, 'burns', v_saved);
end;
$$;
revoke all on function public.sync_usage(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.sync_usage(text, text, jsonb) to anon, authenticated;
