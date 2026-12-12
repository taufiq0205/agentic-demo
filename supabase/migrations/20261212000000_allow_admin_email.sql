-- The project owner's address may sign in alongside <name>@student.com, so the admin can test production.
create or replace function public.hook_restrict_email_domain(event jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(event -> 'user' ->> 'email', '')));
begin
  if v_email ~ '^[^@+]+@student\.com$' or v_email = 'mtaufiq456@gmail.com' then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'error', jsonb_build_object('http_code', 400, 'message', 'Use your student.com email')
  );
end;
$$;
