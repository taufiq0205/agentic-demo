-- Local development and test data. Runs on every `supabase db reset`, never in production.

create extension if not exists pgtap with schema extensions;

-- Test helpers. They are plain (security invoker) functions on purpose:
-- a role switch inside a security definer function would be undone on return.
create schema tests;
grant usage on schema tests to authenticated, anon;

-- Inserts an auth.users row, which fires the profile trigger.
-- The user_id argument is only used below, to give the seed users fixed ids.
create function tests.create_user(email text, user_id uuid default gen_random_uuid())
returns uuid
language plpgsql
as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', user_id, 'authenticated', 'authenticated', email,
    '', now(),
    '{"provider": "email", "providers": ["email"]}', '{}', now(), now(),
    '', '', '', ''
  );
  return user_id;
end;
$$;

create function tests.authenticate_as(user_id uuid)
returns void
language plpgsql
as $$
begin
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
  set local role authenticated;
end;
$$;

create function tests.authenticate_as_anon()
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '', true);
  set local role anon;
end;
$$;

create function tests.clear_auth()
returns void
language plpgsql
as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end;
$$;

-- Call as postgres (after clear_auth), not as a signed-in user.
create function tests.make_started(event_id uuid)
returns void
language sql
as $$
  update public.events set starts_at = now() - interval '1 hour' where id = event_id;
$$;

grant execute on all functions in schema tests to authenticated, anon, postgres;

-- Seed users. Direct inserts skip the Auth Hook, so the profile trigger runs
-- for every row and no domain check applies.
select tests.create_user('student1@student.com', '00000000-0000-0000-0000-0000000000a1');
select tests.create_user('student2@student.com', '00000000-0000-0000-0000-0000000000a2');
select tests.create_user('student3@student.com', '00000000-0000-0000-0000-0000000000a3');
select tests.create_user('organiser@student.com', '00000000-0000-0000-0000-0000000000b1');
select tests.create_user('revoked@student.com', '00000000-0000-0000-0000-0000000000b2');

update public.profiles set organiser_status = 'approved' where id = '00000000-0000-0000-0000-0000000000b1';
update public.profiles set organiser_status = 'revoked' where id = '00000000-0000-0000-0000-0000000000b2';

-- Sample events: two from the approved organiser (one full), one from the revoked organiser.
insert into public.events (id, organiser_id, title, description, location, starts_at, capacity) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1',
   'Intro to Robotics', 'Hands-on session with small robots.', 'Lab 3, Block B',
   now() + interval '7 days', 30),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000b1',
   'Board Game Night', 'Bring a friend.', 'Student Lounge',
   now() + interval '3 days', 2),
  ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000b2',
   'Career Talk', 'Alumni panel.', 'Main Hall',
   now() + interval '10 days', 50);

-- Board Game Night is full.
insert into public.registrations (event_id, student_id) values
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000a2');
