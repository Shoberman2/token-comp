-- Current models for the post picker. Older ones stay.
insert into public.ai_models (name, provider, is_base)
values
  ('Claude Fable 5.2', 'Anthropic', true),
  ('Claude Opus 5.5', 'Anthropic', true),
  ('Claude Sonnet 5.5', 'Anthropic', true),
  ('Claude Haiku 5.5', 'Anthropic', true),
  ('GPT-6.2 Sol', 'OpenAI', true),
  ('GPT-6.2 Astra', 'OpenAI', true),
  ('GPT-6.1 Terra', 'OpenAI', true),
  ('GPT-6 Luna', 'OpenAI', true),
  ('Codex', 'OpenAI', true),
  ('Gemini 4 Neon', 'Google', true),
  ('Gemini 4 Carbon', 'Google', true),
  ('Gemini 4 Hydrogen', 'Google', true),
  ('Gemini 3.8 Flash', 'Google', true),
  ('Grok 4.7', 'xAI', true),
  ('Grok Build', 'xAI', true),
  ('Cursor', 'Anysphere', true),
  ('DeepSeek V4.1', 'DeepSeek', true),
  ('Kimi K3.1 Pro', 'Moonshot AI', true),
  ('Qwen 4 Max', 'Alibaba', true),
  ('Mistral Large 4', 'Mistral', true),
  ('Muse Spark', 'Meta', true)
on conflict (name) do update
set provider = excluded.provider,
    is_base = true;
