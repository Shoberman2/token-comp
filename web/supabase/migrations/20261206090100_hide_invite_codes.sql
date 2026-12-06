-- Anyone could read every profile's join_code with the public key, and a join
-- code makes you someone's friend on sign-up. Profiles stay public, but
-- join_code is no longer readable. Lookups by code already run inside
-- security definer functions (handle_new_user, befriend_with_code), and
-- people read their own code with public.my_join_code().
revoke select on public.profiles from anon, authenticated;
grant select (
  id,
  handle,
  display_name,
  company,
  avatar_url,
  bio,
  website,
  default_model,
  invited_by,
  created_at,
  updated_at
) on public.profiles to anon, authenticated;
