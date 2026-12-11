begin;
select plan(33);

-- Fixtures. org is approved, rev is revoked. s1 to s3 are students.
select tests.create_user('seat-org@student.com', 'aaaaaaaa-0000-0000-0000-000000000001');
select tests.create_user('seat-rev@student.com', 'aaaaaaaa-0000-0000-0000-000000000002');
select tests.create_user('seat-s1@student.com', 'aaaaaaaa-0000-0000-0000-000000000011');
select tests.create_user('seat-s2@student.com', 'aaaaaaaa-0000-0000-0000-000000000012');
select tests.create_user('seat-s3@student.com', 'aaaaaaaa-0000-0000-0000-000000000013');
update public.profiles set organiser_status = 'approved' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
update public.profiles set organiser_status = 'revoked' where id = 'aaaaaaaa-0000-0000-0000-000000000002';

-- e1: capacity 2. e2: revoked organiser. e3: will start. e4: cancelled. e5: student cancels after start.
-- e6: cancelled after a student registers.
insert into public.events (id, organiser_id, title, location, starts_at, capacity) values
  ('eeeeeeee-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'E1', 'Hall', now() + interval '2 days', 2),
  ('eeeeeeee-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000002', 'E2', 'Hall', now() + interval '2 days', 2),
  ('eeeeeeee-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'E3', 'Hall', now() + interval '2 days', 5),
  ('eeeeeeee-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000001', 'E5', 'Hall', now() + interval '2 days', 5),
  ('eeeeeeee-0000-0000-0000-000000000006', 'aaaaaaaa-0000-0000-0000-000000000001', 'E6', 'Hall', now() + interval '2 days', 5);
insert into public.events (id, organiser_id, title, location, starts_at, capacity, status, cancelled_reason, cancelled_at) values
  ('eeeeeeee-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000001', 'E4', 'Hall', now() + interval '2 days', 5, 'cancelled', 'Rain', now());
select tests.make_started('eeeeeeee-0000-0000-0000-000000000003');

-- Register until full.
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000000011');
select lives_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-000000000001')$$,
  's1 registers for e1');
select is((select seats_left from public.events_with_seats where id = 'eeeeeeee-0000-0000-0000-000000000001'),
  1, 'seats_left drops to 1');
select is((select is_registered from public.events_with_seats where id = 'eeeeeeee-0000-0000-0000-000000000001'),
  true, 'is_registered is true for s1');

-- Register twice gives one row.
select lives_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-000000000001')$$,
  'a repeat register succeeds');
select is((select count(*)::int from public.registrations
           where event_id = 'eeeeeeee-0000-0000-0000-000000000001' and student_id = 'aaaaaaaa-0000-0000-0000-000000000011'),
  1, 'a repeat register leaves one row');

select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000000012');
select lives_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-000000000001')$$,
  's2 registers for the last seat');
select is((select seats_left from public.events_with_seats where id = 'eeeeeeee-0000-0000-0000-000000000001'),
  0, 'seats_left is 0 when full');

select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000000013');
select throws_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-000000000001')$$,
  'P0001', 'event_full', 'a full event rejects s3');
select is((select seats_left from public.events_with_seats where id = 'eeeeeeee-0000-0000-0000-000000000001'),
  0, 'seats_left never goes negative');

-- A repeat register on a full event still succeeds for a registered student.
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000000012');
select lives_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-000000000001')$$,
  'a registered student can repeat register on a full event');

-- seats_left is capacity minus registered rows.
select tests.clear_auth();
select is((select seats_left from public.events_with_seats where id = 'eeeeeeee-0000-0000-0000-000000000001'),
  (select e.capacity - count(*)::int from public.events e
   join public.registrations r on r.event_id = e.id and r.status = 'registered'
   where e.id = 'eeeeeeee-0000-0000-0000-000000000001' group by e.capacity),
  'seats_left equals capacity minus registered rows');

-- Cancel, then re-register reuses the row and updates registered_at.
update public.registrations set registered_at = now() - interval '1 day'
  where event_id = 'eeeeeeee-0000-0000-0000-000000000001' and student_id = 'aaaaaaaa-0000-0000-0000-000000000012';
create temp table row_before as
  select id from public.registrations
  where event_id = 'eeeeeeee-0000-0000-0000-000000000001' and student_id = 'aaaaaaaa-0000-0000-0000-000000000012';

select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000000012');
select lives_ok($$select public.cancel_registration('eeeeeeee-0000-0000-0000-000000000001')$$,
  's2 cancels');
select is((select seats_left from public.events_with_seats where id = 'eeeeeeee-0000-0000-0000-000000000001'),
  1, 'seats_left goes up by one after a cancel');
select is((select is_registered from public.events_with_seats where id = 'eeeeeeee-0000-0000-0000-000000000001'),
  false, 'is_registered is false after cancel');
select lives_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-000000000001')$$,
  's2 registers again');
select tests.clear_auth();
select is((select r.id from public.registrations r
           where r.event_id = 'eeeeeeee-0000-0000-0000-000000000001' and r.student_id = 'aaaaaaaa-0000-0000-0000-000000000012'),
  (select id from row_before), 're-register reuses the old row');
select ok((select r.registered_at >= now() and r.status = 'registered' and r.cancelled_at is null
           from public.registrations r
           where r.event_id = 'eeeeeeee-0000-0000-0000-000000000001' and r.student_id = 'aaaaaaaa-0000-0000-0000-000000000012'),
  're-register sets registered_at to the new time');

-- Started, cancelled, missing and signed-out cases.
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000000011');
select throws_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-000000000003')$$,
  'P0001', 'event_started', 'register on a started event is rejected');
select throws_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-000000000004')$$,
  'P0001', 'event_cancelled', 'register on a cancelled event is rejected');
select throws_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-00000000ffff')$$,
  'P0001', 'not_found', 'register on a missing event is not_found');
select tests.clear_auth();
set local role authenticated;
select throws_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-000000000001')$$,
  'P0001', 'not_authenticated', 'register without a user is not_authenticated');
reset role;

-- A revoked organiser's event still takes registrations.
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000000011');
select lives_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-000000000002')$$,
  'a revoked organiser''s event takes a registration');
select is((select seats_left from public.events_with_seats where id = 'eeeeeeee-0000-0000-0000-000000000002'),
  1, 'the revoked organiser''s event counts the registration');

-- Cancel after start is rejected.
select lives_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-000000000005')$$,
  's1 registers for e5');
select tests.clear_auth();
select tests.make_started('eeeeeeee-0000-0000-0000-000000000005');
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000000011');
select throws_ok($$select public.cancel_registration('eeeeeeee-0000-0000-0000-000000000005')$$,
  'P0001', 'event_started', 'cancel after start is rejected');

-- Cancel with no registration changes nothing.
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000000013');
select lives_ok($$select public.cancel_registration('eeeeeeee-0000-0000-0000-000000000001')$$,
  'cancel without a registration succeeds');
select is((select count(*)::int from public.registrations
           where event_id = 'eeeeeeee-0000-0000-0000-000000000001' and student_id = 'aaaaaaaa-0000-0000-0000-000000000013'),
  0, 'cancel without a registration creates no row');
select throws_ok($$select public.cancel_registration('eeeeeeee-0000-0000-0000-00000000ffff')$$,
  'P0001', 'not_found', 'cancel on a missing event is not_found');

-- A student can cancel on a cancelled event.
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000000011');
select lives_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-000000000006')$$,
  's1 registers for e6');
select tests.clear_auth();
update public.events set status = 'cancelled', cancelled_reason = 'Rain', cancelled_at = now()
  where id = 'eeeeeeee-0000-0000-0000-000000000006';
select tests.authenticate_as('aaaaaaaa-0000-0000-0000-000000000011');
select lives_ok($$select public.cancel_registration('eeeeeeee-0000-0000-0000-000000000006')$$,
  'cancel works on a cancelled event');
select is((select status::text from public.registrations
           where event_id = 'eeeeeeee-0000-0000-0000-000000000006' and student_id = 'aaaaaaaa-0000-0000-0000-000000000011'),
  'cancelled', 'the registration is cancelled');
select lives_ok($$select public.cancel_registration('eeeeeeee-0000-0000-0000-000000000006')$$,
  'cancel on an already cancelled registration succeeds');
select is((select count(*)::int from public.registrations
           where event_id = 'eeeeeeee-0000-0000-0000-000000000006' and status = 'cancelled'),
  1, 'cancel on an already cancelled registration changes nothing');

select tests.clear_auth();
select * from finish();
rollback;
