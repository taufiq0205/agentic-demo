-- "Before user created" Auth Hook: only <name>@student.com, no "+" before the "@".
-- Rejects by returning an error object, never by raising.
create function public.hook_restrict_email_domain(event jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(event -> 'user' ->> 'email', '')));
begin
  if v_email ~ '^[^@+]+@student\.com$' then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'error', jsonb_build_object('http_code', 400, 'message', 'Use your student.com email')
  );
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_restrict_email_domain(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_restrict_email_domain(jsonb) from authenticated, anon, public;
