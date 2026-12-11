-- The eight functions. All are security definer with a pinned search path.
-- Guard order: not_authenticated, not_found, not_approved, event_cancelled,
-- event_started, then the function's own checks. Errors are raised as
-- P0001 with the code in message and any extra values as JSON in detail.

create function public.register_for_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'not_authenticated', detail = '';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found', detail = '';
  end if;
  if v_event.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'event_cancelled', detail = '';
  end if;
  if now() >= v_event.starts_at then
    raise exception using errcode = 'P0001', message = 'event_started', detail = '';
  end if;

  -- A repeat call changes nothing and succeeds, even when the event is now full.
  if exists (
    select 1 from public.registrations
    where event_id = p_event_id and student_id = v_uid and status = 'registered'
  ) then
    return;
  end if;

  if (select count(*) from public.registrations
      where event_id = p_event_id and status = 'registered') >= v_event.capacity then
    raise exception using errcode = 'P0001', message = 'event_full', detail = '';
  end if;

  insert into public.registrations (event_id, student_id)
  values (p_event_id, v_uid)
  on conflict (event_id, student_id)
  do update set status = 'registered', registered_at = now(), cancelled_at = null;

  -- Registering ends the student's "Notify me" request.
  delete from public.notify_requests where event_id = p_event_id and student_id = v_uid;
end;
$$;

create function public.cancel_registration(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_was_full boolean;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'not_authenticated', detail = '';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found', detail = '';
  end if;
  -- No event_cancelled guard: a student can cancel on a cancelled event.
  if now() >= v_event.starts_at then
    raise exception using errcode = 'P0001', message = 'event_started', detail = '';
  end if;

  if not exists (
    select 1 from public.registrations
    where event_id = p_event_id and student_id = v_uid and status = 'registered'
  ) then
    return;
  end if;

  v_was_full := (select count(*) from public.registrations
                 where event_id = p_event_id and status = 'registered') >= v_event.capacity;

  update public.registrations
  set status = 'cancelled', cancelled_at = now()
  where event_id = p_event_id and student_id = v_uid;

  if v_was_full then
    insert into public.notifications (user_id, event_id, type, message)
    select n.student_id, p_event_id, 'seat_available', 'A seat is open for ' || v_event.title
    from public.notify_requests n
    where n.event_id = p_event_id
    on conflict (user_id, event_id, type) where read_at is null
    do update set message = excluded.message, created_at = now();
  end if;
end;
$$;

create function public.update_event(
  p_event_id uuid,
  p_title text,
  p_description text,
  p_location text,
  p_starts_at timestamptz,
  p_capacity int
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_registered int;
  v_was_full boolean;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'not_authenticated', detail = '';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.organiser_id <> v_uid then
    raise exception using errcode = 'P0001', message = 'not_found', detail = '';
  end if;
  if not exists (
    select 1 from public.profiles where id = v_uid and organiser_status = 'approved'
  ) then
    raise exception using errcode = 'P0001', message = 'not_approved', detail = '';
  end if;
  if v_event.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'event_cancelled', detail = '';
  end if;
  if now() >= v_event.starts_at then
    raise exception using errcode = 'P0001', message = 'event_started', detail = '';
  end if;

  if coalesce(char_length(trim(p_title)), 0) not between 1 and 120 then
    raise exception using errcode = 'P0001', message = 'invalid_input',
      detail = jsonb_build_object('field', 'title')::text;
  end if;
  if coalesce(char_length(trim(p_location)), 0) not between 1 and 200 then
    raise exception using errcode = 'P0001', message = 'invalid_input',
      detail = jsonb_build_object('field', 'location')::text;
  end if;
  if p_description is null or char_length(p_description) > 2000 then
    raise exception using errcode = 'P0001', message = 'invalid_input',
      detail = jsonb_build_object('field', 'description')::text;
  end if;
  if p_starts_at is null then
    raise exception using errcode = 'P0001', message = 'invalid_input',
      detail = jsonb_build_object('field', 'starts_at')::text;
  end if;
  if p_capacity is null or p_capacity < 1 then
    raise exception using errcode = 'P0001', message = 'invalid_input',
      detail = jsonb_build_object('field', 'capacity')::text;
  end if;

  if p_starts_at is distinct from v_event.starts_at and p_starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'starts_at_in_past', detail = '';
  end if;

  select count(*) into v_registered
  from public.registrations where event_id = p_event_id and status = 'registered';
  if p_capacity < v_registered then
    raise exception using errcode = 'P0001', message = 'capacity_below_registered',
      detail = jsonb_build_object('registered', v_registered)::text;
  end if;

  v_was_full := v_registered >= v_event.capacity;

  update public.events
  set title = p_title,
      description = p_description,
      location = p_location,
      starts_at = p_starts_at,
      capacity = p_capacity,
      updated_at = now()
  where id = p_event_id;

  if v_was_full and p_capacity > v_registered then
    insert into public.notifications (user_id, event_id, type, message)
    select n.student_id, p_event_id, 'seat_available', 'A seat is open for ' || p_title
    from public.notify_requests n
    where n.event_id = p_event_id
    on conflict (user_id, event_id, type) where read_at is null
    do update set message = excluded.message, created_at = now();
  end if;

  if p_title is distinct from v_event.title
     or p_starts_at is distinct from v_event.starts_at
     or p_location is distinct from v_event.location then
    insert into public.notifications (user_id, event_id, type, message)
    select r.student_id, p_event_id, 'event_changed',
           p_title || ' now starts '
           || to_char(p_starts_at at time zone 'Asia/Kuala_Lumpur', 'DD Mon YYYY, HH24:MI')
           || ' at ' || p_location
    from public.registrations r
    where r.event_id = p_event_id and r.status = 'registered'
    on conflict (user_id, event_id, type) where read_at is null
    do update set message = excluded.message, created_at = now();
  end if;
end;
$$;

create function public.cancel_event(p_event_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'not_authenticated', detail = '';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.organiser_id <> v_uid then
    raise exception using errcode = 'P0001', message = 'not_found', detail = '';
  end if;
  if not exists (
    select 1 from public.profiles where id = v_uid and organiser_status = 'approved'
  ) then
    raise exception using errcode = 'P0001', message = 'not_approved', detail = '';
  end if;
  -- already_cancelled takes the place of the generic event_cancelled guard here.
  if v_event.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'already_cancelled', detail = '';
  end if;
  if now() >= v_event.starts_at then
    raise exception using errcode = 'P0001', message = 'event_started', detail = '';
  end if;
  if char_length(v_reason) not between 1 and 500 then
    raise exception using errcode = 'P0001', message = 'reason_required', detail = '';
  end if;

  update public.events
  set status = 'cancelled', cancelled_reason = v_reason, cancelled_at = now(), updated_at = now()
  where id = p_event_id;

  insert into public.notifications (user_id, event_id, type, message)
  select r.student_id, p_event_id, 'event_cancelled',
         v_event.title || ' was cancelled. Reason: ' || v_reason
  from public.registrations r
  where r.event_id = p_event_id and r.status = 'registered'
  on conflict (user_id, event_id, type) where read_at is null
  do update set message = excluded.message, created_at = now();

  delete from public.notify_requests where event_id = p_event_id;
end;
$$;

-- Admin only, from the SQL editor. Granted to no API role.
create function public.reassign_event(p_event_id uuid, p_new_organiser_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found', detail = '';
  end if;
  if v_event.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'event_cancelled', detail = '';
  end if;
  if now() >= v_event.starts_at then
    raise exception using errcode = 'P0001', message = 'event_started', detail = '';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = p_new_organiser_id and organiser_status = 'approved'
  ) then
    raise exception using errcode = 'P0001', message = 'target_not_approved', detail = '';
  end if;

  update public.events
  set organiser_id = p_new_organiser_id, updated_at = now()
  where id = p_event_id;
end;
$$;

create function public.get_participants(p_event_id uuid)
returns table (display_name text, email text, registered_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_organiser_id uuid;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'not_authenticated', detail = '';
  end if;

  select e.organiser_id into v_organiser_id from public.events e where e.id = p_event_id;
  if v_organiser_id is distinct from v_uid then
    raise exception using errcode = 'P0001', message = 'not_found', detail = '';
  end if;
  if not exists (
    select 1 from public.profiles p where p.id = v_uid and p.organiser_status = 'approved'
  ) then
    raise exception using errcode = 'P0001', message = 'not_approved', detail = '';
  end if;

  return query
  select split_part(p.email, '@', 1), p.email, r.registered_at
  from public.registrations r
  join public.profiles p on p.id = r.student_id
  where r.event_id = p_event_id and r.status = 'registered'
  order by r.registered_at;
end;
$$;

create function public.notify_me(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'not_authenticated', detail = '';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found', detail = '';
  end if;
  if v_event.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'event_cancelled', detail = '';
  end if;
  if now() >= v_event.starts_at then
    raise exception using errcode = 'P0001', message = 'event_started', detail = '';
  end if;

  if (select count(*) from public.registrations
      where event_id = p_event_id and status = 'registered') < v_event.capacity then
    raise exception using errcode = 'P0001', message = 'event_not_full', detail = '';
  end if;
  if exists (
    select 1 from public.registrations
    where event_id = p_event_id and student_id = v_uid and status = 'registered'
  ) then
    raise exception using errcode = 'P0001', message = 'already_registered', detail = '';
  end if;

  insert into public.notify_requests (event_id, student_id)
  values (p_event_id, v_uid)
  on conflict do nothing;
end;
$$;

create function public.get_public_event(p_event_id uuid)
returns table (id uuid, title text, starts_at timestamptz, status public.event_status, seats_left int)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.title, e.starts_at, e.status,
         e.capacity - (select count(*)::int from public.registrations r
                       where r.event_id = e.id and r.status = 'registered')
  from public.events e
  where e.id = p_event_id;
$$;

-- Nothing runs unless granted below. Future functions also start with no access.
revoke execute on all functions in schema public from public, anon, authenticated, service_role;
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated, service_role;

grant execute on function
  public.register_for_event(uuid),
  public.cancel_registration(uuid),
  public.notify_me(uuid),
  public.update_event(uuid, text, text, text, timestamptz, int),
  public.cancel_event(uuid, text),
  public.get_participants(uuid)
  to authenticated;
grant execute on function public.get_public_event(uuid) to anon, authenticated;
-- reassign_event is granted to nobody. The admin runs it as postgres in the SQL editor.
-- The Auth Hook keeps working: its grant belongs to supabase_auth_admin, which is not revoked above.
