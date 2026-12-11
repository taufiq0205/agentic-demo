-- Seats view, row-level security, and table grants.

-- Owner rights on purpose (security_invoker unset): the view must count every
-- student's registrations, which row-level security hides from a student.
-- is_registered and is_requested use auth.uid(), so they describe the caller only.
create view public.events_with_seats as
select
  e.id,
  e.organiser_id,
  e.title,
  e.description,
  e.location,
  e.starts_at,
  e.capacity,
  e.status,
  e.cancelled_reason,
  c.registered_count,
  e.capacity - c.registered_count as seats_left,
  exists (
    select 1 from public.registrations r
    where r.event_id = e.id and r.student_id = auth.uid() and r.status = 'registered'
  ) as is_registered,
  exists (
    select 1 from public.notify_requests n
    where n.event_id = e.id and n.student_id = auth.uid()
  ) as is_requested
from public.events e
cross join lateral (
  select count(*)::int as registered_count
  from public.registrations r
  where r.event_id = e.id and r.status = 'registered'
) c;

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.registrations enable row level security;
alter table public.notify_requests enable row level security;
alter table public.notifications enable row level security;

create policy profiles_select_own on profiles
  for select to authenticated using (id = auth.uid());

create policy events_select_all on events
  for select to authenticated using (true);
create policy events_insert_organiser on events
  for insert to authenticated
  with check (
    organiser_id = auth.uid()
    and starts_at > now()
    and exists (select 1 from profiles p
                where p.id = auth.uid() and p.organiser_status = 'approved')
  );

create policy registrations_select_own on registrations
  for select to authenticated using (student_id = auth.uid());

create policy notify_requests_select_own on notify_requests
  for select to authenticated using (student_id = auth.uid());
create policy notify_requests_delete_own on notify_requests
  for delete to authenticated using (student_id = auth.uid());

create policy notifications_select_own on notifications
  for select to authenticated using (user_id = auth.uid());
create policy notifications_update_own on notifications
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Start from nothing for the API roles, then grant back only what the app needs.
-- service_role keeps its default grants (the integration test relies on this).
revoke all on all tables in schema public from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;

grant select on public.events, public.registrations, public.notify_requests,
  public.notifications, public.profiles, public.events_with_seats to authenticated;
-- The select grant on events also lets an insert return its row.
grant insert (organiser_id, title, description, location, starts_at, capacity)
  on public.events to authenticated;
grant delete on public.notify_requests to authenticated;
grant update (read_at) on public.notifications to authenticated;
