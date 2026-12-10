-- Token sync v3: every AI coding tool, not only Claude Code and Codex.
-- `npx aitokenmaxxing` now reads more tools (Grok Build, Gemini CLI, OpenCode and others).
-- sync_usage keeps tool names it knows and counts any other under "Other", so a newer command
-- never loses tokens and no free text reaches a post. Captions name the three biggest tools.
-- Everything else in sync_usage is unchanged from 20261206140000_token_sync_v2.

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
  v_known_tools constant text[] := array[
    'Claude Code', 'Codex', 'Grok Build', 'Gemini CLI', 'OpenCode', 'GitHub Copilot', 'Cursor',
    'Amp', 'Droid', 'Cline', 'Roo Code', 'Kilo Code', 'Qwen Code', 'Kimi CLI', 'OpenClaw', 'Pi',
    'Goose', 'Antigravity', 'Kiro', 'Crush', 'Zed', 'Warp', 'Windsurf', 'Augment', 'Junie', 'Trae',
    'CodeBuddy', 'Codebuff', 'Devin CLI', 'iFlow CLI', 'Muse Code', 'Qoder'
  ];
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

    -- Tools: names the command knows are kept; anything else is counted under "Other", so a
    -- newer command never loses tokens and no free text reaches a post.
    select coalesce(jsonb_agg(jsonb_build_object('name', name, 'tokens', tokens) order by tokens desc), '[]'::jsonb),
           coalesce(sum(tokens), 0)
      into v_tools, v_tokens
    from (
      select case when t->>'name' = any(v_known_tools) then t->>'name' else 'Other' end as name,
             sum((t->>'tokens')::bigint) as tokens
      from (
        select t from jsonb_array_elements(case when jsonb_typeof(v_item->'tools') = 'array' then v_item->'tools' else '[]'::jsonb end) t
        limit 40
      ) e
      where jsonb_typeof(t) = 'object'
        and jsonb_typeof(t->'name') = 'string'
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
    -- The three biggest tools by name, then how many more.
    select 'Synced from ' || string_agg(t->>'name', ' + ' order by ord)
           || case when jsonb_array_length(v_breakdown->'tools') > 3
                   then ' + ' || (jsonb_array_length(v_breakdown->'tools') - 3) || ' more' else '' end
           || ' · npx aitokenmaxxing'
      into v_caption
    from jsonb_array_elements(v_breakdown->'tools') with ordinality as a(t, ord)
    where ord <= 3;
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
