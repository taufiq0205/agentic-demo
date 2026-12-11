-- Tables, enums, indexes and the profile trigger.
-- Policies and grants are in *_views_rls.sql. Functions are in *_functions.sql.

create type public.organiser_status as enum ('none', 'approved', 'revoked');
create type public.event_status as enum ('active', 'cancelled');
create type public.registration_status as enum ('registered', 'cancelled');
create type public.notification_type as enum ('event_cancelled', 'event_changed', 'seat_available');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null,
  organiser_status public.organiser_status not null default 'none'
);
create unique index profiles_email_lower_key on public.profiles (lower(email));

create table public.events (
  id uuid primary key default gen_random_uuid(),
  organiser_id uuid not null references public.profiles (id),
  title text not null,
  description text not null default '',
  location text not null,
  starts_at timestamptz not null,
  capacity int not null,
  status public.event_status not null default 'active',
  cancelled_reason text,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_capacity_check check (capacity >= 1),
  constraint events_title_check check (char_length(trim(title)) between 1 and 120),
  constraint events_location_check check (char_length(trim(location)) between 1 and 200),
  constraint events_description_check check (char_length(description) <= 2000)
);

create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id),
  student_id uuid not null references public.profiles (id),
  status public.registration_status not null default 'registered',
  registered_at timestamptz not null default now(),
  cancelled_at timestamptz,
  unique (event_id, student_id)
);

create table public.notify_requests (
  event_id uuid references public.events (id),
  student_id uuid references public.profiles (id),
  primary key (event_id, student_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  event_id uuid not null references public.events (id),
  type public.notification_type not null,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
-- One-unread rule: at most one unread notification per user, event and type.
create unique index notifications_one_unread_key
  on public.notifications (user_id, event_id, type) where read_at is null;

create index events_starts_at_idx on public.events (starts_at);
create index registrations_student_id_idx on public.registrations (student_id);
create index registrations_event_id_status_idx on public.registrations (event_id, status);
create index notifications_user_id_read_at_idx on public.notifications (user_id, read_at);

-- Every new auth user gets a profile with no organiser rights.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email) values (new.id, lower(new.email));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
