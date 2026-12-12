begin;
select plan(14);

-- Auth runs the hook as supabase_auth_admin. This test cannot switch to that role:
-- only a superuser can grant membership in it, and postgres is not one. The hook
-- reads no tables, so the result does not depend on the caller. The grants below
-- show that supabase_auth_admin can run it.

select is(public.hook_restrict_email_domain('{"user": {"email": "a@student.com"}}'::jsonb),
  '{}'::jsonb, 'a student.com address is allowed');
select is(public.hook_restrict_email_domain('{"user": {"email": " A@Student.com "}}'::jsonb),
  '{}'::jsonb, 'case and surrounding spaces are ignored');
select is(public.hook_restrict_email_domain('{"user": {"email": " MTaufiq456@Gmail.com "}}'::jsonb),
  '{}'::jsonb, 'the project owner address is allowed');
select is(public.hook_restrict_email_domain('{"user": {"email": "someone@gmail.com"}}'::jsonb),
  '{"error": {"http_code": 400, "message": "Use your student.com email"}}'::jsonb,
  'another gmail.com address is rejected');

select is(public.hook_restrict_email_domain('{"user": {"email": "a@student.com.evil.io"}}'::jsonb),
  '{"error": {"http_code": 400, "message": "Use your student.com email"}}'::jsonb,
  'a look-alike suffix domain is rejected');
select is(public.hook_restrict_email_domain('{"user": {"email": "a@evilstudent.com"}}'::jsonb),
  '{"error": {"http_code": 400, "message": "Use your student.com email"}}'::jsonb,
  'a look-alike prefix domain is rejected');
select is(public.hook_restrict_email_domain('{"user": {"email": "a@other.com"}}'::jsonb),
  '{"error": {"http_code": 400, "message": "Use your student.com email"}}'::jsonb,
  'another domain is rejected');
select is(public.hook_restrict_email_domain('{"user": {"email": "a+1@student.com"}}'::jsonb),
  '{"error": {"http_code": 400, "message": "Use your student.com email"}}'::jsonb,
  'a plus address is rejected');
select is(public.hook_restrict_email_domain('{"user": {}}'::jsonb)
            -> 'error' ->> 'http_code',
  '400', 'a missing email is rejected');
select is(public.hook_restrict_email_domain('{"user": {"email": "x@y@student.com"}}'::jsonb)
            -> 'error' ->> 'http_code',
  '400', 'an address with a second @ is rejected');

-- Nobody else can call the hook, and it is not exposed to the API roles.
select is(has_function_privilege('authenticated', 'public.hook_restrict_email_domain(jsonb)', 'execute'),
  false, 'authenticated cannot execute the hook');
select is(has_function_privilege('anon', 'public.hook_restrict_email_domain(jsonb)', 'execute'),
  false, 'anon cannot execute the hook');
-- The functions migration revokes execute on all public functions. The hook must survive that.
select is(has_function_privilege('supabase_auth_admin', 'public.hook_restrict_email_domain(jsonb)', 'execute'),
  true, 'the hook still works after the functions migration');
select is(has_schema_privilege('supabase_auth_admin', 'public', 'usage'),
  true, 'supabase_auth_admin can use the public schema');

select * from finish();
rollback;
