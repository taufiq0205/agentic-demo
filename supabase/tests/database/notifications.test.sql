begin;
select plan(61);

-- Fixtures. org is approved. s1 to s4 are students.
select tests.create_user('note-org@student.com', 'cccccccc-0000-0000-0000-000000000001');
select tests.create_user('note-s1@student.com', 'cccccccc-0000-0000-0000-000000000011');
select tests.create_user('note-s2@student.com', 'cccccccc-0000-0000-0000-000000000012');
select tests.create_user('note-s3@student.com', 'cccccccc-0000-0000-0000-000000000013');
select tests.create_user('note-s4@student.com', 'cccccccc-0000-0000-0000-000000000014');
update public.profiles set organiser_status = 'approved' where id = 'cccccccc-0000-0000-0000-000000000001';

-- e1: capacity 2, full (s1, s2), s3 waits.     e2: capacity 1, full (s1), s3 waits.
-- e3: empty.                                   e4: cancelled, full (s1).
-- e5: started.                                 e6: s1 and s2 registered, s3 waits. Cancelled by the test.
-- e7: s1 registered. Cancelled with a 500-character reason.
-- e8: s1 and s2 registered. Edited by the test.
insert into public.events (id, organiser_id, title, location, starts_at, capacity) values
  ('eeeeeeee-0000-0000-0000-0000000000e1', 'cccccccc-0000-0000-0000-000000000001', 'E1', 'Hall', '2099-01-01 10:00:00+00', 2),
  ('eeeeeeee-0000-0000-0000-0000000000e2', 'cccccccc-0000-0000-0000-000000000001', 'E2', 'Hall', '2099-01-01 10:00:00+00', 1),
  ('eeeeeeee-0000-0000-0000-0000000000e3', 'cccccccc-0000-0000-0000-000000000001', 'E3', 'Hall', '2099-01-01 10:00:00+00', 5),
  ('eeeeeeee-0000-0000-0000-0000000000e5', 'cccccccc-0000-0000-0000-000000000001', 'E5', 'Hall', '2099-01-01 10:00:00+00', 5),
  ('eeeeeeee-0000-0000-0000-0000000000e6', 'cccccccc-0000-0000-0000-000000000001', 'E6', 'Hall', '2099-01-01 10:00:00+00', 5),
  ('eeeeeeee-0000-0000-0000-0000000000e7', 'cccccccc-0000-0000-0000-000000000001', 'E7', 'Hall', '2099-01-01 10:00:00+00', 5),
  ('eeeeeeee-0000-0000-0000-0000000000e8', 'cccccccc-0000-0000-0000-000000000001', 'E8', 'Hall', '2099-01-01 10:00:00+00', 5);
insert into public.events (id, organiser_id, title, location, starts_at, capacity, status, cancelled_reason, cancelled_at) values
  ('eeeeeeee-0000-0000-0000-0000000000e4', 'cccccccc-0000-0000-0000-000000000001', 'E4', 'Hall', '2099-01-01 10:00:00+00', 1, 'cancelled', 'Rain', now());
select tests.make_started('eeeeeeee-0000-0000-0000-0000000000e5');
insert into public.registrations (event_id, student_id) values
  ('eeeeeeee-0000-0000-0000-0000000000e1', 'cccccccc-0000-0000-0000-000000000011'),
  ('eeeeeeee-0000-0000-0000-0000000000e1', 'cccccccc-0000-0000-0000-000000000012'),
  ('eeeeeeee-0000-0000-0000-0000000000e2', 'cccccccc-0000-0000-0000-000000000011'),
  ('eeeeeeee-0000-0000-0000-0000000000e4', 'cccccccc-0000-0000-0000-000000000011'),
  ('eeeeeeee-0000-0000-0000-0000000000e6', 'cccccccc-0000-0000-0000-000000000011'),
  ('eeeeeeee-0000-0000-0000-0000000000e6', 'cccccccc-0000-0000-0000-000000000012'),
  ('eeeeeeee-0000-0000-0000-0000000000e7', 'cccccccc-0000-0000-0000-000000000011'),
  ('eeeeeeee-0000-0000-0000-0000000000e8', 'cccccccc-0000-0000-0000-000000000011'),
  ('eeeeeeee-0000-0000-0000-0000000000e8', 'cccccccc-0000-0000-0000-000000000012');
insert into public.notify_requests (event_id, student_id) values
  ('eeeeeeee-0000-0000-0000-0000000000e1', 'cccccccc-0000-0000-0000-000000000013'),
  ('eeeeeeee-0000-0000-0000-0000000000e2', 'cccccccc-0000-0000-0000-000000000013'),
  ('eeeeeeee-0000-0000-0000-0000000000e6', 'cccccccc-0000-0000-0000-000000000013');

-- Capacity below the registered count is rejected, with the count in detail.
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000001');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e1', 'E1', '', 'Hall', '2099-01-01 10:00:00+00', 1)$$,
  'P0001', 'capacity_below_registered', 'capacity below the registered count is rejected');
do $$
declare v_detail text;
begin
  perform public.update_event('eeeeeeee-0000-0000-0000-0000000000e1', 'E1', '', 'Hall', '2099-01-01 10:00:00+00', 1);
exception when others then
  get stacked diagnostics v_detail = pg_exception_detail;
  perform set_config('t.detail', v_detail, true);
end $$;
select is(current_setting('t.detail'), '{"registered": 2}', 'the error detail carries the registered count');

-- A rise that frees a seat on a full event notifies the waiting students and keeps their requests.
select lives_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e1', 'E1', '', 'Hall', '2099-01-01 10:00:00+00', 3)$$,
  'raising capacity on a full event is accepted');
select tests.clear_auth();
select is((select count(*)::int from public.notifications
           where user_id = 'cccccccc-0000-0000-0000-000000000013' and event_id = 'eeeeeeee-0000-0000-0000-0000000000e1' and type = 'seat_available'),
  1, 'the waiting student gets one seat_available notification');
select is((select message from public.notifications
           where user_id = 'cccccccc-0000-0000-0000-000000000013' and event_id = 'eeeeeeee-0000-0000-0000-0000000000e1' and type = 'seat_available'),
  'A seat is open for E1', 'the seat_available text matches the design');
select is((select count(*)::int from public.notify_requests
           where student_id = 'cccccccc-0000-0000-0000-000000000013' and event_id = 'eeeeeeee-0000-0000-0000-0000000000e1'),
  1, 'the Notify me request stays');
select is((select count(*)::int from public.notifications
           where user_id in ('cccccccc-0000-0000-0000-000000000011', 'cccccccc-0000-0000-0000-000000000012')),
  0, 'registered students get no seat_available notification');

-- A rise that frees no seat sends nothing.
update public.notifications set read_at = now() where user_id = 'cccccccc-0000-0000-0000-000000000013';
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000001');
select lives_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e1', 'E1', '', 'Hall', '2099-01-01 10:00:00+00', 4)$$,
  'raising capacity on an event with seats is accepted');
select tests.clear_auth();
select is((select count(*)::int from public.notifications where user_id = 'cccccccc-0000-0000-0000-000000000013'),
  1, 'a rise on an event that was not full sends nothing');

-- A cancel on an event that was not full sends nothing.
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000011');
select lives_ok($$select public.cancel_registration('eeeeeeee-0000-0000-0000-0000000000e1')$$,
  's1 cancels on a non-full event');
select tests.clear_auth();
select is((select count(*)::int from public.notifications where user_id = 'cccccccc-0000-0000-0000-000000000013'),
  1, 'a cancel on a non-full event sends nothing');

-- A cancel on a full event notifies. s4 asks through notify_me.
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000014');
select lives_ok($$select public.notify_me('eeeeeeee-0000-0000-0000-0000000000e2')$$,
  's4 presses Notify me on a full event');
select lives_ok($$select public.notify_me('eeeeeeee-0000-0000-0000-0000000000e2')$$,
  'a repeat Notify me succeeds');
select tests.clear_auth();
select is((select count(*)::int from public.notify_requests where event_id = 'eeeeeeee-0000-0000-0000-0000000000e2' and student_id = 'cccccccc-0000-0000-0000-000000000014'),
  1, 'a repeat Notify me leaves one request');
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000011');
select lives_ok($$select public.cancel_registration('eeeeeeee-0000-0000-0000-0000000000e2')$$,
  's1 cancels on a full event');
select tests.clear_auth();
select is((select count(*)::int from public.notifications
           where event_id = 'eeeeeeee-0000-0000-0000-0000000000e2' and type = 'seat_available'
             and user_id in ('cccccccc-0000-0000-0000-000000000013', 'cccccccc-0000-0000-0000-000000000014')),
  2, 'both waiting students are notified');
select is((select count(*)::int from public.notifications
           where event_id = 'eeeeeeee-0000-0000-0000-0000000000e2' and user_id = 'cccccccc-0000-0000-0000-000000000011'),
  0, 'the student who cancelled is not notified');
select is((select count(*)::int from public.notify_requests where event_id = 'eeeeeeee-0000-0000-0000-0000000000e2'),
  2, 'the requests stay after the notification');

-- s3 takes the seat first: their request ends, s4's stays. Then the seat frees again: s4's unread notification is reused.
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000013');
select lives_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-0000000000e2')$$,
  's3 takes the seat');
select tests.clear_auth();
select is((select count(*)::int from public.notify_requests where event_id = 'eeeeeeee-0000-0000-0000-0000000000e2'),
  1, 'registering ended only s3''s request');
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000013');
select lives_ok($$select public.cancel_registration('eeeeeeee-0000-0000-0000-0000000000e2')$$,
  's3 cancels again');
select tests.clear_auth();
select is((select count(*)::int from public.notifications
           where event_id = 'eeeeeeee-0000-0000-0000-0000000000e2' and type = 'seat_available'
             and user_id = 'cccccccc-0000-0000-0000-000000000014' and read_at is null),
  1, 'a second open seat reuses the unread notification');

-- notify_me rejections.
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000012');
select throws_ok($$select public.notify_me('eeeeeeee-0000-0000-0000-0000000000e3')$$,
  'P0001', 'event_not_full', 'notify_me on an event with seats is rejected');
select throws_ok($$select public.notify_me('eeeeeeee-0000-0000-0000-0000000000e4')$$,
  'P0001', 'event_cancelled', 'notify_me on a cancelled event is rejected');
select throws_ok($$select public.notify_me('eeeeeeee-0000-0000-0000-0000000000e5')$$,
  'P0001', 'event_started', 'notify_me on a started event is rejected');
select throws_ok($$select public.notify_me('eeeeeeee-0000-0000-0000-00000000ffff')$$,
  'P0001', 'not_found', 'notify_me on a missing event is not_found');
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000011');
select throws_ok($$select public.notify_me('eeeeeeee-0000-0000-0000-0000000000e4')$$,
  'P0001', 'event_cancelled', 'the cancelled check comes before the registered check');
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000013');
select lives_ok($$select public.register_for_event('eeeeeeee-0000-0000-0000-0000000000e2')$$,
  's3 registers for the last seat of e2');
select throws_ok($$select public.notify_me('eeeeeeee-0000-0000-0000-0000000000e2')$$,
  'P0001', 'already_registered', 'a registered student cannot press Notify me');

-- cancel_event: reason rules, one notification per registered student, requests deleted.
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000001');
select throws_ok($$select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000e6', '   ')$$,
  'P0001', 'reason_required', 'an empty reason is rejected');
select throws_ok($$select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000e6', repeat('x', 501))$$,
  'P0001', 'reason_required', 'a 501-character reason is rejected');
select throws_ok($$select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000e6', null)$$,
  'P0001', 'reason_required', 'a null reason is rejected');
select lives_ok($$select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000e6', '  Speaker is ill  ')$$,
  'a valid reason is accepted');
select lives_ok($$select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000e7', repeat('x', 500))$$,
  'a 500-character reason is accepted');
select tests.clear_auth();
select is((select cancelled_reason from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000e6'),
  'Speaker is ill', 'the reason is stored trimmed');
select is((select status::text from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000e6'),
  'cancelled', 'the event is marked cancelled');
select ok((select cancelled_at is not null from public.events where id = 'eeeeeeee-0000-0000-0000-0000000000e6'),
  'cancelled_at is set');
select results_eq(
  $$select user_id::text, message from public.notifications
    where event_id = 'eeeeeeee-0000-0000-0000-0000000000e6' and type = 'event_cancelled' order by user_id$$,
  $$values ('cccccccc-0000-0000-0000-000000000011', 'E6 was cancelled. Reason: Speaker is ill'),
           ('cccccccc-0000-0000-0000-000000000012', 'E6 was cancelled. Reason: Speaker is ill')$$,
  'each registered student gets one event_cancelled notification with the design text');
select is((select count(*)::int from public.notify_requests where event_id = 'eeeeeeee-0000-0000-0000-0000000000e6'),
  0, 'cancel_event deletes the Notify me requests');
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000001');
select throws_ok($$select public.cancel_event('eeeeeeee-0000-0000-0000-0000000000e6', 'Again')$$,
  'P0001', 'already_cancelled', 'a second cancel_event is rejected');
select tests.clear_auth();
select is((select count(*)::int from public.notifications
           where event_id = 'eeeeeeee-0000-0000-0000-0000000000e6' and type = 'event_cancelled'),
  2, 'a second cancel_event sends no new notifications');

-- event_changed: title, start time and location notify. Description and capacity do not.
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000001');
select lives_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e8', 'E8', '', 'New Hall', '2099-01-01 10:00:00+00', 5)$$,
  'a location change is accepted');
select tests.clear_auth();
select is((select count(*)::int from public.notifications where event_id = 'eeeeeeee-0000-0000-0000-0000000000e8' and type = 'event_changed'),
  2, 'each registered student gets one event_changed notification');
select is((select message from public.notifications
           where event_id = 'eeeeeeee-0000-0000-0000-0000000000e8' and type = 'event_changed' and user_id = 'cccccccc-0000-0000-0000-000000000011'),
  'E8 now starts 01 Jan 2099, 18:00 at New Hall', 'the text shows the title, Kuala Lumpur time and location');
select is((select count(*)::int from public.notifications
           where event_id = 'eeeeeeee-0000-0000-0000-0000000000e8' and user_id = 'cccccccc-0000-0000-0000-000000000013'),
  0, 'a student who is not registered gets nothing');

-- A second change before the first is read updates the same row (the conflict path).
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000001');
select lives_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e8', 'E8 Final', '', 'New Hall', '2099-01-02 01:30:00+00', 5)$$,
  'a title and start time change is accepted');
select tests.clear_auth();
select is((select count(*)::int from public.notifications
           where event_id = 'eeeeeeee-0000-0000-0000-0000000000e8' and type = 'event_changed' and user_id = 'cccccccc-0000-0000-0000-000000000011'),
  1, 'a second change before reading leaves one notification');
select is((select message from public.notifications
           where event_id = 'eeeeeeee-0000-0000-0000-0000000000e8' and type = 'event_changed' and user_id = 'cccccccc-0000-0000-0000-000000000011'),
  'E8 Final now starts 02 Jan 2099, 09:30 at New Hall', 'the notification shows the latest details');

-- A change to description or capacity alone sends nothing. Read the old ones first,
-- so a wrongly sent notification would show up as a new unread row.
update public.notifications set read_at = now()
  where event_id = 'eeeeeeee-0000-0000-0000-0000000000e8' and type = 'event_changed';
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000001');
select lives_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e8', 'E8 Final', 'More detail', 'New Hall', '2099-01-02 01:30:00+00', 6)$$,
  'a description and capacity change is accepted');
select tests.clear_auth();
select is((select count(*)::int from public.notifications
           where event_id = 'eeeeeeee-0000-0000-0000-0000000000e8' and type = 'event_changed' and read_at is null),
  0, 'a description and capacity change sends no event_changed notification');

-- The notifications are already read, so the next change makes a new unread one.
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000001');
select lives_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e8', 'E8 Final', 'More detail', 'Main Hall', '2099-01-02 01:30:00+00', 6)$$,
  'a change after reading is accepted');
select tests.clear_auth();
select is((select count(*)::int from public.notifications
           where event_id = 'eeeeeeee-0000-0000-0000-0000000000e8' and type = 'event_changed' and user_id = 'cccccccc-0000-0000-0000-000000000011'),
  2, 'a change after reading adds a new notification');
select is((select count(*)::int from public.notifications
           where event_id = 'eeeeeeee-0000-0000-0000-0000000000e8' and type = 'event_changed' and user_id = 'cccccccc-0000-0000-0000-000000000011' and read_at is null),
  1, 'exactly one of them is unread');

-- update_event input checks.
select tests.authenticate_as('cccccccc-0000-0000-0000-000000000001');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e3', '   ', '', 'Hall', '2099-01-01 10:00:00+00', 5)$$,
  'P0001', 'invalid_input', 'an empty title raises invalid_input');
do $$
declare v_detail text;
begin
  perform public.update_event('eeeeeeee-0000-0000-0000-0000000000e3', '   ', '', 'Hall', '2099-01-01 10:00:00+00', 5);
exception when others then
  get stacked diagnostics v_detail = pg_exception_detail;
  perform set_config('t.detail', v_detail, true);
end $$;
select is(current_setting('t.detail'), '{"field": "title"}', 'invalid_input names the field');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e3', repeat('x', 121), '', 'Hall', '2099-01-01 10:00:00+00', 5)$$,
  'P0001', 'invalid_input', 'a 121-character title raises invalid_input');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e3', 'E3', '', repeat('x', 201), '2099-01-01 10:00:00+00', 5)$$,
  'P0001', 'invalid_input', 'a 201-character location raises invalid_input');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e3', 'E3', repeat('x', 2001), 'Hall', '2099-01-01 10:00:00+00', 5)$$,
  'P0001', 'invalid_input', 'a 2001-character description raises invalid_input');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e3', 'E3', '', 'Hall', '2099-01-01 10:00:00+00', 0)$$,
  'P0001', 'invalid_input', 'capacity 0 raises invalid_input');
select throws_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e3', 'E3', '', 'Hall', now() - interval '1 hour', 5)$$,
  'P0001', 'starts_at_in_past', 'a new start time in the past is rejected');
select lives_ok($$select public.update_event('eeeeeeee-0000-0000-0000-0000000000e3', 'E3', '', 'Hall', '2099-01-01 10:00:00+00', 5)$$,
  'saving with the same start time needs no new future check');

select * from finish();
rollback;
