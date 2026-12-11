begin;
select plan(94);

-- Fixtures.
--   org1, org2: approved organisers. nobody: organiser_status none. rev: revoked.
--   s1, s2: students.
select tests.create_user('perm-org1@student.com', 'bbbbbbbb-0000-0000-0000-000000000001');
select tests.create_user('perm-org2@student.com', 'bbbbbbbb-0000-0000-0000-000000000002');
select tests.create_user('perm-none@student.com', 'bbbbbbbb-0000-0000-0000-000000000003');
select tests.create_user('perm-rev@student.com', 'bbbbbbbb-0000-0000-0000-000000000004');
select tests.create_user('perm-s1@student.com', 'bbbbbbbb-0000-0000-0000-000000000011');
select tests.create_user('perm-s2@student.com', 'bbbbbbbb-0000-0000-0000-000000000012');
update public.profiles set organiser_status = 'approved'
  where id in ('bbbbbbbb-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
update public.profiles set organiser_status = 'revoked' where id = 'bbbbbbbb-0000-0000-0000-000000000004';

-- e1: org1, capacity 1, s1 registered, s2 has a Notify me request.
-- e2: owned by the revoked organiser. e3: org1, cancelled by the test. e4: org1, started.
-- e5: owned by the none organiser. e6: org1, moved by reassign_event.
insert into public.events (id, organiser_id, title, location, starts_at, capacity) values
  ('eeeeeeee-0000-0000-0000-0000000000e1', 'bbbbbbbb-0000-0000-0000-000000000001', 'E1', 'Hall', '2099-01-01 10:00:00+00', 1),
  ('eeeeeeee-0000-0000-0000-0000000000e2', 'bbbbbbbb-0000-0000-0000-000000000004', 'E2', 'Hall', '2099-01-01 10:00:00+00', 5),
  ('eeeeeeee-0000-0000-0000-0000000000e3', 'bbbbbbbb-0000-0000-0000-000000000001', 'E3', 'Hall', '2099-01-01 10:00:00+00', 5),
  ('eeeeeeee-0000-0000-0000-0000000000e4', 'bbbbbbbb-0000-0000-0000-000000000001', 'E4', 'Hall', '2099-01-01 10:00:00+00', 5),
  ('eeeeeeee-0000-0000-0000-0000000000e5', 'bbbbbbbb-0000-0000-0000-000000000003', 'E5', 'Hall', '2099-01-01 10:00:00+00', 5),
  ('eeeeeeee-0000-0000-0000-0000000000e6', 'bbbbbbbb-0000-0000-0000-000000000001', 'E6', 'Hall', '2099-01-01 10:00:00+00', 5);
select tests.make_started('eeeeeeee-0000-0000-0000-0000000000e4');
insert into public.registrations (event_id, student_id) values
  ('eeeeeeee-0000-0000-0000-0000000000e1', 'bbbbbbbb-0000-0000-0000-000000000011'),
  ('eeeeeeee-0000-0000-0000-0000000000e3', 'bbbbbbbb-0000-0000-0000-000000000011');
insert into public.notify_requests (event_id, student_id) values
  ('eeeeeeee-0000-0000-0000-0000000000e1', 'bbbbbbbb-0000-0000-0000-000000000012');
insert into public.notifications (id, user_id, event_id, type, message) values
  ('ffffffff-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000011',
   'eeeeeeee-0000-0000-0000-0000000000e1', 'event_changed', 'old message');

-- Grants: the API roles can run only what the design lists.
select set_eq(
  $$select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')$$,
  array['get_public_event'], 'anon can execute only get_public_event');
select set_eq(
  $$select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')$$,
  array['register_for_event', 'cancel_registration', 'notify_me', 'update_event',
        'cancel_event', 'get_participants', 'get_public_event'],
  'authenticated can execute the user-facing functions and get_public_event');
select is(has_function_privilege('service_role', 'public.reassign_event(uuid, uuid)', 'execute'),
  false, 'service_role cannot execute reassign_event');
select is(has_function_privilege('service_role', 'public.register_for_event(uuid)', 'execute'),
  false, 'service_role cannot execute register_for_event');
select is(has_function_privilege('supabase_auth_admin', 'public.hook_restrict_email_domain(jsonb)', 'execute'),
  true, 'supabase_auth_admin can execute the Auth Hook');
create function public.zz_throwaway() returns int language sql as 'select 1';
select is(has_function_privilege('anon', 'public.zz_throwaway()', 'execute'),
  false, 'a new function is not executable by anon');
select is(has_function_privilege('authenticated', 'public.zz_throwaway()', 'execute'),
  false, 'a new function is not executable by authenticated');
select is(has_function_privilege('service_role', 'public.zz_throwaway()', 'execute'),
  false, 'a new function is not executable by service_role');

-- reassign_event: no API role can call it. The admin (postgres) can.
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000001');
select throws_ok($$select public.reassign_event('eeeeeeee-0000-0000-0000-0000000000e6', 'bbbbbbbb-0000-0000-0000-000000000002')$$,
  '42501', 'permission denied for function reassign_event', 'authenticated cannot call reassign_event');
select tests.authenticate_as_anon();
select throws_ok($$select public.reassign_event('eeeeeeee-0000-0000-0000-0000000000e6', 'bbbbbbbb-0000-0000-0000-000000000002')$$,
  '42501', 'permission denied for function reassign_event', 'anon cannot call reassign_event');
select tests.clear_auth();
select throws_ok($$select public.reassign_event('eeeeeeee-0000-0000-0000-0000000000e6', 'bbbbbbbb-0000-0000-0000-000000000003')$$,
  'P0001', 'target_not_approved', 'reassign_event rejects a target that is not approved');
select throws_ok($$select public.reassign_event('eeeeeeee-0000-0000-0000-0000000000e6', 'bbbbbbbb-0000-0000-0000-000000000004')$$,
  'P0001', 'target_not_approved', 'reassign_event rejects a revoked target');
select throws_ok($$select public.reassign_event('eeeeeeee-0000-0000-0000-0000000000e4', 'bbbbbbbb-0000-0000-0000-000000000002')$$,
  'P0001', 'event_started', 'reassign_event rejects a started event');
select throws_ok($$select public.reassign_event('eeeeeeee-0000-0000-0000-00000000ffff', 'bbbbbbbb-0000-0000-0000-000000000002')$$,
  'P0001', 'not_found', 'reassign_event rejects a missing event');
select lives_ok($$select public.reassign_event('eeeeeeee-0000-0000-0000-0000000000e6', 'bbbbbbbb-0000-0000-0000-000000000002')$$,
  'postgres can reassign to an approved organiser');
select is((select organiser_id from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000e6'),
  'bbbbbbbb-0000-0000-0000-000000000002'::uuid, 'the event now belongs to the new organiser');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000002');
select lives_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e6', 'E6', 'moved', 'Hall', '2099-01-01 10:00:00+00', 5)$$,
  'the new organiser can edit the moved event');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000001');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e6', 'E6', 'old owner', 'Hall', '2099-01-01 10:00:00+00', 5)$$,
  'P0001', 'not_found', 'the old organiser can no longer edit the moved event');

-- update_event: owner succeeds. Everyone else is rejected.
select lives_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e1', 'E1', 'new description', 'Hall', '2099-01-01 10:00:00+00', 1)$$,
  'the owner can update an event');
select is((select description from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000e1'),
  'new description', 'update_event writes the change');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000002');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e1', 'E1', 'hijack', 'Hall', '2099-01-01 10:00:00+00', 1)$$,
  'P0001', 'not_found', 'another approved organiser gets not_found from update_event');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000011');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e1', 'E1', 'hijack', 'Hall', '2099-01-01 10:00:00+00', 1)$$,
  'P0001', 'not_found', 'a student gets not_found from update_event');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000003');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e5', 'E5', 'x', 'Hall', '2099-01-01 10:00:00+00', 5)$$,
  'P0001', 'not_approved', 'a none organiser gets not_approved from update_event');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000004');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e2', 'E2', 'x', 'Hall', '2099-01-01 10:00:00+00', 5)$$,
  'P0001', 'not_approved', 'a revoked organiser gets not_approved from update_event');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000001');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e4', 'E4', 'x', 'Hall', '2099-01-01 10:00:00+00', 5)$$,
  'P0001', 'event_started', 'update_event rejects a started event');

-- cancel_event: wrong callers first, then the owner, then a second cancel.
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000002');
select throws_ok($$select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000e3', 'No')$$,
  'P0001', 'not_found', 'another approved organiser gets not_found from cancel_event');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000011');
select throws_ok($$select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000e3', 'No')$$,
  'P0001', 'not_found', 'a student gets not_found from cancel_event');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000003');
select throws_ok($$select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000e5', 'No')$$,
  'P0001', 'not_approved', 'a none organiser gets not_approved from cancel_event');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000004');
select throws_ok($$select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000e2', 'No')$$,
  'P0001', 'not_approved', 'a revoked organiser gets not_approved from cancel_event');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000001');
select throws_ok($$select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000e4', 'Late')$$,
  'P0001', 'event_started', 'cancel_event rejects a started event');
select lives_ok($$select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000e3', 'Speaker is ill')$$,
  'the owner can cancel an event');
select throws_ok($$select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000e3', 'Again')$$,
  'P0001', 'already_cancelled', 'a second cancel_event is rejected');
select is((select cancelled_reason from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000e3'),
  'Speaker is ill', 'a second cancel_event keeps the first reason');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e3', 'E3', 'x', 'Hall', '2099-01-01 10:00:00+00', 5)$$,
  'P0001', 'event_cancelled', 'update_event rejects a cancelled event');

-- get_participants.
select is((select count(*)::int from public.get_participants('eeeeeeee-0000-0000-0000-0000000000e1')),
  1, 'the owner gets the registered student');
select results_eq(
  $$select display_name, email from public.get_participants('eeeeeeee-0000-0000-0000-0000000000e1')$$,
  $$values ('perm-s1'::text, 'perm-s1@student.com'::text)$$,
  'get_participants returns the name part and the email');
select ok((select registered_at is not null from public.get_participants('eeeeeeee-0000-0000-0000-0000000000e1')),
  'get_participants returns registered_at');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000002');
select throws_ok($$select * from public.get_participants('eeeeeeee-0000-0000-0000-0000000000e1')$$,
  'P0001', 'not_found', 'another approved organiser gets not_found from get_participants');
select throws_ok($$select * from public.get_participants('eeeeeeee-0000-0000-0000-00000000ffff')$$,
  'P0001', 'not_found', 'a missing event looks the same as a non-owned one');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000011');
select throws_ok($$select * from public.get_participants('eeeeeeee-0000-0000-0000-0000000000e1')$$,
  'P0001', 'not_found', 'a student gets not_found from get_participants');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000003');
select throws_ok($$select * from public.get_participants('eeeeeeee-0000-0000-0000-0000000000e5')$$,
  'P0001', 'not_approved', 'a none organiser gets not_approved from get_participants');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000004');
select throws_ok($$select * from public.get_participants('eeeeeeee-0000-0000-0000-0000000000e2')$$,
  'P0001', 'not_approved', 'a revoked organiser gets not_approved from get_participants');
select tests.clear_auth();
set local role authenticated;
select throws_ok($$select * from public.get_participants('eeeeeeee-0000-0000-0000-0000000000e1')$$,
  'P0001', 'not_authenticated', 'get_participants without a user is not_authenticated');
reset role;

-- notify_me and cancel_registration: wrong-caller cases.
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000012');
select lives_ok($$select public.notify_me('eeeeeeee-0000-0000-0000-0000000000e1')$$,
  'a student can press Notify me on a full event');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000011');
select throws_ok($$select public.notify_me('eeeeeeee-0000-0000-0000-0000000000e1')$$,
  'P0001', 'already_registered', 'a registered student cannot press Notify me');
select tests.clear_auth();
set local role authenticated;
select throws_ok($$select public.notify_me('eeeeeeee-0000-0000-0000-0000000000e1')$$,
  'P0001', 'not_authenticated', 'notify_me without a user is not_authenticated');
select throws_ok($$select public.cancel_registration('eeeeeeee-0000-0000-0000-0000000000e1')$$,
  'P0001', 'not_authenticated', 'cancel_registration without a user is not_authenticated');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e1', 'E1', 'x', 'Hall', '2099-01-01 10:00:00+00', 1)$$,
  'P0001', 'not_authenticated', 'update_event without a user is not_authenticated');
select throws_ok($$select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000e1', 'x')$$,
  'P0001', 'not_authenticated', 'cancel_event without a user is not_authenticated');
reset role;

-- get_public_event: open to anon, no student data.
select tests.authenticate_as_anon();
select results_eq(
  $$select title, seats_left from public.get_public_event('eeeeeeee-0000-0000-0000-0000000000e1')$$,
  $$values ('E1'::text, 0)$$,
  'anon can read the public event');
select is((select count(*)::int from public.get_public_event('eeeeeeee-0000-0000-0000-00000000ffff')),
  0, 'a missing event returns zero rows');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000011');
select is((select count(*)::int from public.get_public_event('eeeeeeee-0000-0000-0000-0000000000e1')),
  1, 'a signed-in student can read the public event');
select tests.clear_auth();
select is((select proargnames from pg_proc where proname = 'get_public_event'),
  array['p_event_id', 'id', 'title', 'starts_at', 'status', 'seats_left'],
  'get_public_event returns only event fields');

-- events_with_seats: authenticated only, and is_registered describes the caller.
select tests.authenticate_as_anon();
select throws_ok($$select count(*) from public.events_with_seats$$,
  '42501', 'permission denied for view events_with_seats', 'anon cannot read events_with_seats');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000011');
select is((select is_registered from public.events_with_seats where id = 'eeeeeeee-0000-0000-0000-0000000000e1'),
  true, 'events_with_seats shows s1 as registered');
select is((select is_requested from public.events_with_seats where id = 'eeeeeeee-0000-0000-0000-0000000000e1'),
  false, 'events_with_seats does not show s1 as having a Notify me request');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000012');
select is((select is_registered from public.events_with_seats where id = 'eeeeeeee-0000-0000-0000-0000000000e1'),
  false, 'events_with_seats does not show s2 as registered');
select is((select is_requested from public.events_with_seats where id = 'eeeeeeee-0000-0000-0000-0000000000e1'),
  true, 'events_with_seats shows s2''s Notify me request');
select is((select registered_count from public.events_with_seats where id = 'eeeeeeee-0000-0000-0000-0000000000e1'),
  1, 'a student sees the count of everyone''s registrations through the view');

-- Policies: events.
select is((select count(*)::int from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000e1'),
  1, 'a student can read any event');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000001');
select lives_ok($$insert into public.events (organiser_id, title, location, starts_at, capacity)
  values ('bbbbbbbb-0000-0000-0000-000000000001', 'New', 'Hall', now() + interval '1 day', 3)$$,
  'an approved organiser can create their own event');
select throws_ok($$insert into public.events (organiser_id, title, location, starts_at, capacity)
  values ('bbbbbbbb-0000-0000-0000-000000000002', 'New', 'Hall', now() + interval '1 day', 3)$$,
  '42501', 'new row violates row-level security policy for table "events"',
  'an organiser cannot create an event for another organiser');
select throws_ok($$insert into public.events (organiser_id, title, location, starts_at, capacity)
  values ('bbbbbbbb-0000-0000-0000-000000000001', 'New', 'Hall', now() - interval '1 day', 3)$$,
  '42501', 'new row violates row-level security policy for table "events"',
  'an organiser cannot create an event in the past');
select throws_ok($$insert into public.events (organiser_id, title, location, starts_at, capacity, status)
  values ('bbbbbbbb-0000-0000-0000-000000000001', 'New', 'Hall', now() + interval '1 day', 3, 'cancelled')$$,
  '42501', 'permission denied for table events', 'a client cannot set the status column on insert');
select throws_ok($$insert into public.events (organiser_id, title, location, starts_at, capacity)
  values ('bbbbbbbb-0000-0000-0000-000000000001', '   ', 'Hall', now() + interval '1 day', 3)$$,
  '23514', 'new row for relation "events" violates check constraint "events_title_check"',
  'a table check rejects an empty title');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000003');
select throws_ok($$insert into public.events (organiser_id, title, location, starts_at, capacity)
  values ('bbbbbbbb-0000-0000-0000-000000000003', 'New', 'Hall', now() + interval '1 day', 3)$$,
  '42501', 'new row violates row-level security policy for table "events"',
  'a none organiser cannot create an event');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000004');
select throws_ok($$insert into public.events (organiser_id, title, location, starts_at, capacity)
  values ('bbbbbbbb-0000-0000-0000-000000000004', 'New', 'Hall', now() + interval '1 day', 3)$$,
  '42501', 'new row violates row-level security policy for table "events"',
  'a revoked organiser cannot create an event');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000001');
select throws_ok($$update public.events set capacity = 99 where id = 'eeeeeeee-0000-0000-0000-0000000000e1'$$,
  '42501', 'permission denied for table events', 'the owner cannot update events directly');
select throws_ok($$delete from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000e1'$$,
  '42501', 'permission denied for table events', 'the owner cannot delete events directly');

-- Policies: registrations, profiles, notifications (direct writes), and reads of other users' rows.
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000012');
select throws_ok($$insert into public.registrations (event_id, student_id)
  values ('eeeeeeee-0000-0000-0000-0000000000e2', 'bbbbbbbb-0000-0000-0000-000000000012')$$,
  '42501', 'permission denied for table registrations', 'a student cannot insert a registration');
select throws_ok($$update public.registrations set status = 'cancelled'$$,
  '42501', 'permission denied for table registrations', 'a student cannot update a registration');
select throws_ok($$delete from public.registrations$$,
  '42501', 'permission denied for table registrations', 'a student cannot delete a registration');
select throws_ok($$update public.profiles set organiser_status = 'approved' where id = 'bbbbbbbb-0000-0000-0000-000000000012'$$,
  '42501', 'permission denied for table profiles', 'a student cannot make themselves an organiser');
select throws_ok($$insert into public.profiles (id, email)
  values ('bbbbbbbb-0000-0000-0000-0000000000ff', 'perm-extra@student.com')$$,
  '42501', 'permission denied for table profiles', 'a student cannot insert a profile');
select throws_ok($$delete from public.profiles where id = 'bbbbbbbb-0000-0000-0000-000000000012'$$,
  '42501', 'permission denied for table profiles', 'a student cannot delete a profile');
select throws_ok($$insert into public.notifications (user_id, event_id, type, message)
  values ('bbbbbbbb-0000-0000-0000-000000000012', 'eeeeeeee-0000-0000-0000-0000000000e1', 'seat_available', 'x')$$,
  '42501', 'permission denied for table notifications', 'a student cannot insert a notification');
select throws_ok($$insert into public.notify_requests (event_id, student_id)
  values ('eeeeeeee-0000-0000-0000-0000000000e2', 'bbbbbbbb-0000-0000-0000-000000000012')$$,
  '42501', 'permission denied for table notify_requests', 'a student cannot insert a Notify me request directly');
select is((select count(*)::int from public.registrations where event_id = 'eeeeeeee-0000-0000-0000-0000000000e1'), 0, 's2 cannot read other students'' registrations');
select is((select count(*)::int from public.notifications where user_id = 'bbbbbbbb-0000-0000-0000-000000000011'), 0, 's2 cannot read other users'' notifications');
select is((select count(*)::int from public.profiles where id in ('bbbbbbbb-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000011', 'bbbbbbbb-0000-0000-0000-000000000012')), 1, 's2 can read only their own profile');
select is((select count(*)::int from public.notify_requests where student_id = 'bbbbbbbb-0000-0000-0000-000000000012'),
  1, 's2 can read their own Notify me request');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000011');
select is((select count(*)::int from public.notify_requests where event_id = 'eeeeeeee-0000-0000-0000-0000000000e1'), 0, 's1 cannot read s2''s Notify me request');
select is((select count(*)::int from public.registrations where event_id in ('eeeeeeee-0000-0000-0000-0000000000e1', 'eeeeeeee-0000-0000-0000-0000000000e3')), 2, 's1 can read their own registrations');
select is((select count(*)::int from public.notifications where event_id in ('eeeeeeee-0000-0000-0000-0000000000e1', 'eeeeeeee-0000-0000-0000-0000000000e3')), 2, 's1 can read their own notifications');

-- notify_requests_delete_own.
select lives_ok($$delete from public.notify_requests$$, 's1 can run a delete on notify_requests');
select tests.clear_auth();
select is((select count(*)::int from public.notify_requests where student_id = 'bbbbbbbb-0000-0000-0000-000000000012'),
  1, 's1 cannot delete s2''s request');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000012');
select lives_ok($$delete from public.notify_requests where event_id = 'eeeeeeee-0000-0000-0000-0000000000e1'$$,
  's2 can remove their own request');
select tests.clear_auth();
select is((select count(*)::int from public.notify_requests where student_id = 'bbbbbbbb-0000-0000-0000-000000000012'),
  0, 's2''s request is gone');

-- notifications_update_own: read_at only.
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000012');
select lives_ok($$update public.notifications set read_at = now()$$, 's2 can run an update on notifications');
select tests.clear_auth();
select ok((select read_at is null from public.notifications where id = 'ffffffff-0000-0000-0000-000000000001'),
  's2 cannot mark s1''s notification read');
select tests.authenticate_as('bbbbbbbb-0000-0000-0000-000000000011');
select throws_ok($$update public.notifications set user_id = 'bbbbbbbb-0000-0000-0000-000000000012'$$,
  '42501', 'permission denied for table notifications', 'user_id cannot be changed');
select throws_ok($$update public.notifications set message = 'forged'$$,
  '42501', 'permission denied for table notifications', 'message cannot be changed');
select lives_ok($$update public.notifications set read_at = now() where id = 'ffffffff-0000-0000-0000-000000000001'$$,
  'a user can mark their own notification read');
select tests.clear_auth();
select ok((select read_at is not null from public.notifications where id = 'ffffffff-0000-0000-0000-000000000001'),
  'read_at is set');

select * from finish();
rollback;
