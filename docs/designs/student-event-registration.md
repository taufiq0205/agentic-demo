# Student Event Registration System

*   **Author:** Muhammad Taufiq
*   **Status:** Proposed
*   **Date:** 2026-12-12

--------------------------------------------------------------------------------

## Overview

A web app where about 100 students browse events, register, and cancel. Organisers, approved by an admin, create and manage their own events and see who registered. Each event card shows the remaining seats and a "registered" badge when the student is signed up. The interface works on phones and desktops.

## The Problem

Events are announced on social media and sign-ups are collected through Google Forms. With several events running each week, a student cannot tell which ones they have already signed up for. Organisers get a separate form and sheet per event, and nothing stops a form from accepting more people than there are seats.

The proposed solution is one app with one list of events, one record of each student's registrations, and one seat count per event that stays accurate when two students register at the same moment.

## Goals

*   Every event shows an accurate remaining-seat count, including when two students register for the last seat at the same time.
*   A student sees at a glance which events they are registered for: a "registered" badge on each event card, and a "My events" page sorted by date.
*   A student cannot register twice for the same event.
*   Each event shows the start date and time the organiser set, and a countdown to that start.
*   Students register and cancel any time before the event starts. Full events show as full and cannot be registered.
*   Students sign in with a verified `student.com` email.
*   Admin-approved organisers create, update, and cancel only their own events. They set the date and time, and the capacity. They can see the participant list and export it as CSV.
*   Capacity cannot be set below the current number of registrations. Raising it is allowed.
*   Cancelling an event needs two confirmations and a written reason. The event stays visible as "cancelled" with the reason, and registered students get a bell notification.
*   When an organiser changes an event's title, start time, or location, registered students get a bell notification that shows the event's current title, start time, and location.
*   Students can press "Notify me" on a full event and get a bell notification when a seat opens or capacity is raised.
*   Each event has a public link that shows title, date, and seats left, so organisers can share it on social media.
*   The interface uses one column on phones and a card grid on larger screens.

## Non-Goals

*   Email or push notifications. The bell icon is the only channel.
*   A waitlist with automatic promotion. "Notify me" covers this need.
*   Recording which student viewed which event.
*   A built-in admin screen for approving organisers. The admin changes a flag in the database.
*   Search and filter beyond a date-sorted list and a text box.
*   Payments, ticketing, QR check-in, and attendance tracking.
*   Importing old Google Form data.

## Open Questions

*   **SMTP provider**: Which provider sends the sign-in codes (for example Resend, Brevo, or the school's mail server)? The Supabase project is on the free plan. Decide before launch.

## Critical User Journeys (CUJs)

### CUJ 1: Student registers and later cancels

*   **Given**: A verified student is signed in. An event has at least one free seat and has not started.
*   **When**: The student presses Register, then later presses Cancel on "My events".
*   **Then**: The card shows "registered" and the remaining seats drop by one. After cancelling, the badge disappears and the seats go up by one. Pressing Register twice, or in two tabs, creates one registration only.

### CUJ 2: Two students take the last seat

*   **Given**: An event has one seat left. Two students press Register at the same moment.
*   **When**: Both requests reach the server.
*   **Then**: One student is registered. The other sees "Sorry, this event just filled up". The seat count is 0 and never negative.

### CUJ 3: Student asks to be told when a seat opens

*   **Given**: An event is full and the student is not registered.
*   **When**: The student presses "Notify me". Later, a registered student cancels.
*   **Then**: The student gets a bell notification linking to the event. If another student takes the seat first, the request stays and the student is notified when the next seat opens. The request ends when the student registers or removes it.

### CUJ 4: Organiser creates and manages an event

*   **Given**: An approved organiser is signed in.
*   **When**: The organiser creates an event with a future start time and a capacity, then later changes the capacity.
*   **Then**: The event is listed. A capacity below the current registrations is rejected with a message showing the current count. A higher capacity is accepted and "Notify me" students are notified.

### CUJ 5: Organiser cancels an event

*   **Given**: An organiser owns an event with registered students.
*   **When**: The organiser chooses Cancel, confirms, then confirms again by entering a reason and typing the event title.
*   **Then**: The event is marked "cancelled" and stays visible with the reason. Each registered student gets a bell notification. Another organiser cannot cancel this event.

### CUJ 6: Organiser changes event details

*   **Given**: An organiser owns an event with registered students.
*   **When**: The organiser changes the start time or location and saves, then changes it again before students open the first notification.
*   **Then**: Each registered student has one unread "event changed" notification that shows the latest details. A save that changes only the description or capacity sends no such notification.

### CUJ 7: Organiser is revoked

*   **Given**: An organiser has upcoming events with registrations.
*   **When**: The admin revokes the organiser.
*   **Then**: Their upcoming events are frozen: they stay visible with registrations kept, and the organiser cannot edit or cancel them, view participants, or export them. The admin can restore the organiser, or move the events to another approved organiser with `reassign_event`, who can then edit or cancel them.

### CUJ 8: Organiser exports participants

*   **Given**: An organiser owns an event with registrations.
*   **When**: The organiser opens the participant list and presses Export CSV.
*   **Then**: The organiser downloads a CSV of the registered students. An organiser who does not own the event gets "not found".

## Technical Plan (Architecture)

**Stack:** Supabase (Auth, Postgres, row-level security) with a Next.js App Router front end hosted on Vercel.

### Component layout

Writes that affect seats or send notifications go through Postgres functions: register, cancel, notify me, update event, and cancel event. The browser and Next.js never insert or update `registrations` directly, and never update `events` or insert `notify_requests` or `notifications` directly. Each function checks who is calling, locks what it changes, writes the change, and writes the notifications in one transaction. This puts the seat count, duplicate rule, and ownership rule in one place that every screen shares. Three single-row writes use plain row-level security policies instead: creating an event, removing a "Notify me" request, and marking a notification read.

```text
Browser (Next.js pages, Vercel)
   |  supabase-js with the user's session (components call the functions directly;
   |  server components read lists with the server client)
   v
Supabase Auth  --email one-time code, domain must be student.com-->  auth.users
   |
   v
Postgres
   tables:    profiles, events, registrations, notify_requests, notifications
   views:     events_with_seats (capacity minus active registrations)
   functions: register_for_event, cancel_registration, notify_me,
              update_event, cancel_event, reassign_event,
              get_participants, get_public_event
   RLS:       reads for own data; direct writes only for create event,
              remove notify-me request, mark notification read
```

### Data model

| Table | Columns | Rules |
| :--- | :--- | :--- |
| `profiles` | `id` (= auth user id), `email`, `organiser_status` (`none`, `approved`, `revoked`) | Email is lower-cased and unique. The admin is the Supabase project owner and has no row-level role in the app. The admin sets `organiser_status` in the Supabase dashboard. No sign-up path creates an organiser. A trigger after a user is created inserts the row with `organiser_status = none`. |
| `events` | `id`, `organiser_id`, `title`, `description`, `location`, `starts_at` (UTC), `capacity`, `status` (`active`, `cancelled`), `cancelled_reason`, `cancelled_at`, `created_at`, `updated_at` | `id` is a random UUID, so public share links cannot be guessed by counting. `capacity >= 1`. `title` and `location` are not empty after trimming. `title` is at most 120 characters, `location` at most 200, `description` at most 2000. `starts_at` must be in the future when created, and when changed by `update_event`. Events are never deleted. |
| `registrations` | `id`, `event_id`, `student_id`, `status` (`registered`, `cancelled`), `registered_at`, `cancelled_at` | `UNIQUE(event_id, student_id)`. Cancelling sets `status = cancelled`. Registering again flips it back and sets `registered_at` to the new time. |
| `notify_requests` | `event_id`, `student_id` | `UNIQUE(event_id, student_id)`. A row stays until the student registers for the event or removes it. |
| `notifications` | `id`, `user_id`, `event_id`, `type`, `message`, `created_at`, `read_at` | `type` is one of `event_cancelled`, `event_changed`, `seat_available`. **One-unread rule:** a student has at most one unread notification per event and type. A function that would add another instead sets the existing one's `message` to the new text and its `created_at` to now. A partial unique index on `(user_id, event_id, type)` where `read_at` is null enforces this under concurrent calls. |

Remaining seats are never stored. The view `events_with_seats` returns these columns: `id`, `organiser_id`, `title`, `description`, `location`, `starts_at`, `capacity`, `status`, `cancelled_reason`, `registered_count` (count of registrations with `status = 'registered'`), `seats_left` (`capacity - registered_count`), `is_registered` (the caller has a `registered` row), and `is_requested` (the caller has a `notify_requests` row). The last two use `auth.uid()` inside the view, so they describe the signed-in caller only.

### Functions

All functions run as security definer. All except `reassign_event` and `get_public_event` read the caller from `auth.uid()`. `get_public_event` is open to everyone by design and returns no student data. `reassign_event` has no caller check, and its safety is that no API role can run it. `EXECUTE` is revoked from `public`, `anon`, `authenticated`, and `service_role`, then granted to `authenticated` for the user-facing functions and to both `anon` and `authenticated` for `get_public_event` (a signed-in student who opens a shared link queries as `authenticated`, which is not a member of `anon`). `reassign_event` is granted to nobody.

`reassign_event` is the only function meant for the admin. It is not granted to `authenticated` or `anon`, so it cannot be called through the API. The admin calls it from the Supabase SQL editor, which runs as the `postgres` role.


*   **`register_for_event(event_id)`**: Lock the event row. Reject if the event is cancelled, has started, or is full. Insert the registration, or flip a cancelled one back to `registered`. A repeat call for an already registered student changes nothing and succeeds. Delete the student's `notify_requests` row for this event (registering is what ends the request).
*   **`cancel_registration(event_id)`**: Lock the event row. Reject if `now() >= starts_at`. If the caller has no `registered` row for the event, change nothing and succeed. Otherwise set the registration to `cancelled`. This also works on a cancelled event. If the event was full before this cancel, write a `seat_available` notification for every `notify_requests` row on the event. The one-unread rule applies to `seat_available` notifications. The requests stay, so a student who misses the seat is told when the next one opens.
*   **`update_event(event_id, ...)`**: Caller must own the event and be `approved`. Lock the event row. Reject if the event is cancelled or has started. Require a future `starts_at` only when `starts_at` changes. Reject if the new capacity is below the registered count, and return the current count in the error. If the event was full and the capacity rise frees at least one seat, notify `notify_requests` students as above. If `starts_at`, `location`, or `title` changed, write an `event_changed` notification for each registered student. The message always shows the event's current title, start time, and location. The one-unread rule keeps repeated edits from stacking up.
*   **`cancel_event(event_id, reason)`**: Caller must own the event and be `approved`. Lock the event row (so a registration cannot slip in and miss its notification). Reject if the event is already cancelled (no change to the reason, no new notifications) or has started. The reason is required (1 to 500 characters). Set `status = cancelled` and store the reason and time. Write an `event_cancelled` notification for each registered student. Delete the event's `notify_requests` rows. The two confirmations are screen steps. The server enforces the reason.
*   **`reassign_event(event_id, new_organiser_id)`**: Admin only, through the SQL editor (no API grant). Reject if the event is cancelled or has started, or if the new organiser is not `approved`. Lock the event row and set `organiser_id`. It sends no notification, because title, start time, and location do not change. Used to move a revoked organiser's events to someone else.
*   **`get_participants(event_id)`**: Returns registered students (name part of email, email, `registered_at`). A non-owner gets `not_found`, so a probing organiser cannot tell the event exists. An owner who is not `approved` gets `not_approved`. A revoked organiser cannot view or export participants.
*   **`notify_me(event_id)`**: Lock the event row (so the request cannot slip in between a cancel that frees a seat and its notifications). Insert a `notify_requests` row for the caller. Rejects if the event is cancelled, has started, is not full, or the caller is already registered. A repeat call changes nothing.
*   **`get_public_event(event_id)`**: Callable without signing in. Returns title, start time, status, and seats left, and nothing about students. A missing event returns zero rows.

Ownership is checked inside each function that changes or reads an event's participants with `events.organiser_id = auth.uid()`, never from a value sent by the client. A revoked organiser, or anyone whose status is `none`, fails the `approved` check. This is what freezes their events. The admin recovers a frozen event by restoring the organiser, or by moving the event to another approved organiser with `reassign_event`.

### Function contract

**Guard order.** Every function checks in this order and stops at the first failure: `not_authenticated` (except `get_public_event` and `reassign_event`); `not_found` (the event does not exist, or an owner function is called by a non-owner); `not_approved` (the owner's `organiser_status` is not `approved`); `event_cancelled`; `event_started`; then the function's own checks (`invalid_input`, `reason_required`, `already_cancelled`, `event_full`, `event_not_full`, `already_registered`, `starts_at_in_past`, `capacity_below_registered`). `cancel_registration` on a missing event raises `not_found`; with no `registered` row it succeeds without change. Inserting an event directly can also fail a table check (SQLSTATE 23514); `errors.ts` maps that to the `invalid_input` message.

**Errors.** Every failure is raised with `raise exception using errcode = 'P0001', message = '<code>', detail = '<json or empty>'`. The browser reads the code from `error.message` and extra values from `error.details`. Codes:

| Code | Raised when | Message shown to the user |
| :--- | :--- | :--- |
| `not_authenticated` | No signed-in user | "Sign in to continue" |
| `not_found` | The event does not exist, or the caller does not own it | "You cannot do that" |
| `not_approved` | The caller's `organiser_status` is not `approved` | "You cannot do that" |
| `event_cancelled` | The event is cancelled | "This event was cancelled" |
| `event_started` | `now() >= starts_at` | "This event has already started" |
| `event_full` | No seats left | "Sorry, this event just filled up" |
| `event_not_full` | `notify_me` on an event with seats | "This event still has seats" |
| `already_registered` | `notify_me` by a registered student | "You are already registered" |
| `capacity_below_registered` | New capacity is below the registered count. Detail: `{"registered": N}` | "Capacity cannot be below the N students already registered" |
| `invalid_input` | `update_event` receives an empty (after trimming) title or location, a title over 120, a location over 200, a description over 2000, or capacity below 1. Detail: `{"field": "title"}`. A direct event insert that fails a table check maps to the same message | "Check the form fields" |
| `reason_required` | Cancellation reason empty after trimming, or over 500 characters | "Enter a reason (up to 500 characters)" |
| `already_cancelled` | `cancel_event` on a cancelled event | "This event is already cancelled" |
| `starts_at_in_past` | A new `starts_at` is not in the future | "Choose a start time in the future" |
| `target_not_approved` | `reassign_event` target is not `approved` | Shown in the SQL editor only |

**Signatures** (all ids are `uuid`):

| Function | Parameters | Returns |
| :--- | :--- | :--- |
| `register_for_event`, `cancel_registration`, `notify_me` | `p_event_id` | nothing |
| `update_event` | `p_event_id`, `p_title text`, `p_description text`, `p_location text`, `p_starts_at timestamptz`, `p_capacity int` | nothing. All fields are always sent. The function detects changes by comparing them with the stored values. |
| `cancel_event` | `p_event_id`, `p_reason text` | nothing |
| `reassign_event` | `p_event_id`, `p_new_organiser_id` | nothing |
| `get_participants` | `p_event_id` | rows of `display_name text` (the part of the email before `@`), `email text`, `registered_at timestamptz`. A non-owner gets `not_found`. |
| `get_public_event` | `p_event_id` | rows of `id uuid`, `title text`, `starts_at timestamptz`, `status`, `seats_left int`. A missing event returns zero rows. |

**Notification text** (times shown as `DD Mon YYYY, HH24:MI` in Asia/Kuala_Lumpur; the bell links to `/events/{event_id}`):

*   `event_cancelled`: "{title} was cancelled. Reason: {reason}"
*   `event_changed`: "{title} now starts {starts_at} at {location}"
*   `seat_available`: "A seat is open for {title}"

### Access rules (row-level security)

Row-level security is on for all five tables. These are the policies, and no others exist:

```sql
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
```

*   The `events` insert policy reads `profiles` with the caller's rights, which works because `profiles_select_own` lets a user read their own row.
*   Column grants limit the direct writes: `insert` on `events` only for `organiser_id`, `title`, `description`, `location`, `starts_at`, `capacity` (all other columns take their defaults, so a client cannot set cancellation fields or timestamps), and `update` on `notifications` only for `read_at`. Table checks enforce `capacity >= 1`, non-empty title and location, and the length limits.
*   There are no insert, update, or delete policies for `registrations`, `profiles`, or `events` updates. Edits go through `update_event` and cancellations through `cancel_event`. Organisers read participants only through `get_participants`.
*   `events_with_seats` runs with its owner's rights, so it can count every student's registrations, which row-level security hides from a student. It is granted to `authenticated` only, with `SELECT` revoked from `anon`.
*   The public share page reads one event through `get_public_event`, which returns title, start time, status, and seats left, and nothing about students.

### Sign-in

Supabase Auth with email one-time codes (6 digits, valid for 600 seconds, one resend per 60 seconds).

**Domain rule.** Supabase's "before user created" Auth Hook calls the Postgres function `public.hook_restrict_email_domain(event jsonb) returns jsonb`. It reads the address from `event->'user'->>'email'`, trims and lower-cases it, and rejects it unless it ends with exactly `@student.com` and has no `+` before the `@`. One exception: the project owner's address `mtaufiq456@gmail.com` is also allowed, so the admin can test production sign-in. The first rule blocks look-alike domains such as `student.com.evil.io`. The second stops one person from holding several accounts and seats with `a+1@student.com`. To allow, the function returns `{}`. To reject, it returns `{"error": {"http_code": 400, "message": "Use your student.com email"}}`; it does not raise an exception. The login page shows that message from the `signInWithOtp` error. Locally the hook is registered with `[auth.hook.before_user_created]` (`enabled = true`, `uri = "pg-functions://postgres/public/hook_restrict_email_domain"`). In production it is enabled in the Supabase dashboard. `execute` on the function is granted to `supabase_auth_admin` and revoked from `authenticated`, `anon`, and `public`.

**Profiles.** After a user is created, a trigger inserts a `profiles` row with `organiser_status = none`. The admin sets `organiser_status = approved` in the dashboard to make someone an organiser.

**Email templates.** Supabase's default templates send links. Both the "Confirm signup" template (new users) and the "Magic Link" template (returning users) must include `{{ .Token }}` so students receive a typed code. The login page verifies it with `verifyOtp` and `type: 'email'`. Templates are files under `supabase/templates/` for local development and are pasted into the dashboard for production.

**Dependency: custom email sender.** Supabase's built-in email sender has a low hourly limit (see the Supabase documentation) and is meant for development. About 100 students signing in needs a custom SMTP provider configured in the Supabase project before launch. This is for sign-in codes only. Notification emails remain a non-goal. The provider is an open question.

### Screens (Next.js App Router)

*   `/login`: enter email, enter code.
*   `/events`: upcoming events (start time in the future) sorted by start time, including cancelled ones labelled "Cancelled". A text box filters by title and location in the browser. Each card shows remaining seats, a "registered" badge (`is_registered`), a "Full" label, and a "Notify me" button on full events that shows "Notifying you" with a remove option when `is_requested`.
*   `/events/[id]`: event detail with absolute date, time, and timezone (Asia/Kuala_Lumpur) first and a countdown second. Register and Cancel buttons.
*   `/my-events`: events where `is_registered` is true, upcoming first (earliest first), then past (latest first). Cancelled events the student was registered for stay visible with the reason. Landing page after sign-in.
*   `/e/[id]`: public share page with title, date, seats left, and a text-only preview card for social media (Open Graph title and description, no image). A "Sign in to register" button.
*   `/organiser`: the organiser's events with registered count and seats left. A non-owner who opens `/organiser/events/[id]` gets a not-found page, and a revoked owner is redirected to `/organiser`. A revoked organiser sees a banner "Your organiser access is not active" with edit and participant actions hidden. `/organiser/events/new` and `/organiser/events/[id]` for create, edit, participant list, and the cancel flow. `/organiser/events/[id]/participants.csv` is a route handler that calls `get_participants` and returns CSV.
*   Header bell: the count of all unread notifications, and a list of the latest 20 that link to events. Fetched on page load and every 60 seconds.
*   Times are entered in Asia/Kuala_Lumpur, stored in UTC, and shown in Asia/Kuala_Lumpur. Cancel buttons hide once the event starts, and the server rejects late requests regardless.
*   Layout is mobile-first with Tailwind CSS: one column on phones, a card grid on larger screens.

### Event states

*   **Upcoming:** `active` and `starts_at` is in the future. It shows as "Full" when no seats remain (derived from seats).
*   **Cancelled:** `status = cancelled`. Stays visible with the reason.
*   **Past:** `starts_at` has passed. Moves to the history list. Registration and cancellation close at `starts_at`.

## Design Decisions

*   Organisers also use `student.com` emails, so one domain rule covers every account. The admin works in the Supabase dashboard and SQL editor.
*   **Frozen event:** an event whose organiser is not `approved`. The organiser cannot edit, cancel, view participants for, or export it. The admin restores the organiser or moves the event with `reassign_event`. Students can still register and cancel on a frozen event.
*   Re-registering after cancelling reuses the old registration row.
*   The bell polls every 60 seconds. Supabase Realtime is not used.
*   Success measure: every event shows an accurate remaining-seat count.

## Risks and Mitigations

| Risk | What goes wrong | Mitigation |
| :--- | :--- | :--- |
| A function skips the ownership check | An organiser reads or changes another organiser's event and participant emails. | Ownership check in each user-facing function. Each has a test that calls it as the wrong user. |
| A security-definer function is callable by the wrong role | A signed-out visitor runs a write. | In the functions migration, revoke `EXECUTE` on all functions from `public`, `anon`, `authenticated`, and `service_role` (and set default privileges so new functions start revoked), then grant `authenticated` on the user-facing functions and `anon` plus `authenticated` on `get_public_event` only. Pin the search path and validate inputs in each function. A pgTAP test checks each grant. |
| The admin account or the SQL editor is compromised | An attacker can reassign events or edit any row. | Use a strong password and two-factor sign-in on the Supabase account. Admin actions run only from the dashboard. |
| Free-tier project pauses after inactivity | Students see errors until someone resumes the project. | A daily Vercel Cron call to `/api/health`. If students report errors, check the Supabase project status first. |
| Sign-in codes are not delivered | Students cannot sign in. | Custom SMTP provider configured and tested before launch. |
| Two students take the last seat | Overbooking and a wrong seat count. | Row lock and derived count in one transaction, with a 20-way parallel test. |
| A migration breaks a function the live front end calls | Registrations fail until the front end is fixed. | Free projects have no managed backups, so run `pg_dump` before each production migration and keep the file. Redeploy the previous front end with Vercel Instant Rollback only if the schema change did not remove a function it calls. |

## Alternatives Considered

### Alternative A: View tracking with "notify viewers when capacity is lowered"

*   **Pros**: Reaches interested students without any action from them.
*   **Cons**: Records which identifiable student opened which event, with no retention or consent rule. "Opened" is unclear (bots and page prefetch would count). Lowering capacity gives non-registered viewers nothing to act on.
*   **Reason for Rejection**: privacy cost and an inverted trigger. The opt-in "Notify me" button covers the real need (a seat opens or capacity rises) and needs no tracking table.

### Alternative B: Hard delete of cancelled events

*   **Pros**: Simpler data. No "cancelled" state to display.
*   **Cons**: Removes the registrations and the reason that students need to see, and the records needed to send notifications.
*   **Reason for Rejection**: students must still see "cancelled, with reason" in their list. Events are marked cancelled and kept.

### Alternative C: Stored seat counter on the event

*   **Pros**: One column read, no count query.
*   **Cons**: Can drift from real registrations after a failed write or a missed update, which breaks the one success measure (accurate seat count).
*   **Reason for Rejection**: remaining seats are derived from registrations inside one locked transaction.

### Alternative D: Waitlist with automatic promotion

*   **Pros**: A freed seat goes to the next student with no race to refresh.
*   **Cons**: Needs a queue, a promotion step, and rules for students who do not respond.
*   **Reason for Rejection**: too much for about 100 users. "Notify me" gives the same signal with one small table.

### Alternative E: Custom API (Node/TypeScript plus Postgres)

*   **Pros**: All logic is in code that is easy to unit test.
*   **Cons**: More to build and host: authentication, sessions, and a server to maintain.
*   **Reason for Rejection**: Supabase Auth and Postgres functions cover the same rules with less code to maintain, and a custom API needs its own authentication, sessions, and hosting.

### Alternative F: Single Next.js app with server actions and an ORM

*   **Pros**: One codebase and one deploy.
*   **Cons**: Auth, database hosting, and permissions are all separate choices to build. Server actions are harder to test in isolation as logic grows.
*   **Reason for Rejection**: Supabase supplies auth and the database in one service.

### Alternative G: Email notifications alongside the bell

*   **Pros**: Reaches students who do not open the app.
*   **Cons**: Needs an email sender, templates, and delivery handling.
*   **Reason for Rejection**: Scope is the bell icon only. The `notifications` table lets email be added later. Revisit if students report missing notifications.

### Alternative H: Built-in admin screen for approving organisers

*   **Pros**: No database access needed to approve someone.
*   **Cons**: Adds screens and states (applications, rejections, revocations) for a few organisers per term.
*   **Reason for Rejection**: The admin changes `organiser_status` in the Supabase dashboard.

### Alternative I: Supabase Realtime for the bell

*   **Pros**: Notifications appear without waiting for the next poll.
*   **Cons**: Needs socket handling and subscription cleanup in the browser. At about 100 users and a few events per week, a 60-second delay costs little.
*   **Reason for Rejection**: Polling every 60 seconds is simpler and enough for this size.

### Alternative J: New registration row for each re-registration

*   **Pros**: Keeps a full history of each register and cancel.
*   **Cons**: Conflicts with `UNIQUE(event_id, student_id)`, which is the rule that prevents duplicates. Needs a partial unique index and a more complex seat count.
*   **Reason for Rejection**: Reusing the row keeps the duplicate rule and the seat count simple. `registered_at` records the latest registration time.

### Alternative K: Password or magic-link sign-in

*   **Pros**: Familiar to students. A magic link needs one click instead of typing a code.
*   **Cons**: Passwords add reset flows and weak-password risk. Magic links open in the wrong browser or app on phones.
*   **Reason for Rejection**: Email one-time codes need no passwords and work across devices.

### Alternative L: Every write as a function

*   **Pros**: One rule for all writes. Clients never write any table.
*   **Cons**: More security-definer functions, each a way around row-level security and each needing its own wrong-user test.
*   **Reason for Rejection**: Functions are used where locking or notifications are needed. Three single-row writes use plain policies.

## Non-Functional Requirements

*   **Security and privacy:** Seat, notification, and event-edit writes go through Postgres functions that read the caller from `auth.uid()`. The three direct writes are limited by row-level security policies. Every function that changes an event or reads its participants checks ownership and returns "not found" on a mismatch. Security-definer functions pin their search path. The service-role key is never sent to the browser. The cancellation reason and all user text are escaped when rendered. CSV cells that begin with `=`, `+`, `-`, `@`, a tab, or a carriage return are prefixed with a quote so spreadsheets do not run them as formulas. Participant emails are visible only to the event's approved organiser and to the admin through the dashboard.
*   **Performance:** About 100 users and a few events per week. No caching or queues are planned at this size. Event lists are one query on `events_with_seats`.
*   **Rollout and rollback:** Configure the custom SMTP sender and test a sign-in code before launch (see Risks and Mitigations for the backup and rollback steps). Run the old Google Form and the app in parallel for one event, then retire the form. Migrations are forward-only SQL files.

--------------------------------------------------------------------------------

## Future Improvements

*   **Email notifications:** Send the same `notifications` rows by email.
*   **Calendar export:** A downloadable `.ics` file per event.
*   **Admin screen:** An approval queue for organisers if the dashboard flag becomes a chore.
*   **Waitlist:** Automatic promotion if "Notify me" proves too slow in practice.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

Each phase ends buildable and testable. Do not start a phase until the previous one's exit command passes. Files marked "generated" are produced by a tool; edit them only as stated.

**Toolchain:** Node 22 LTS, npm, Next.js 16 with the App Router, React 19, TypeScript 5, Tailwind CSS 4, Vitest, ESLint with `eslint-config-next`, and the Supabase CLI installed as a dev dependency (`supabase`, so `npm run` scripts find it). In Next.js 16 the `middleware` file is named `proxy`. Local sign-in codes arrive in the Supabase local mail inbox (Mailpit) at `http://localhost:54324`.

### Phase A: Project scaffold

Exit: `npm run lint && npm run typecheck && npm run build` pass.

1.  Scaffold (generated). At the repository root, run `npx create-next-app@latest . --ts --eslint --tailwind --app --src-dir --import-alias "@/*" --use-npm` and accept the defaults. It does not conflict with `docs/` or `.kiro/`. It generates `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `.gitignore`, `next-env.d.ts`, `README.md`, `public/`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, and `src/app/favicon.ico`. Afterwards: delete the sample SVGs in `public/`; keep the generated `layout.tsx` and `page.tsx` (Phase D replaces their content); confirm `tsconfig.json` has `"strict": true`; confirm Tailwind 4 is wired the generated way (`@tailwindcss/postcss` in `postcss.config.mjs`, `@import "tailwindcss"` in `globals.css`, no `tailwind.config` file).
2.  `package.json` (Modify): Run `npm install @supabase/supabase-js @supabase/ssr` and `npm install -D vitest supabase typescript @types/node @types/react @types/react-dom`. Add `"engines": {"node": ">=22"}`. Set scripts: `dev` = `next dev`; `build` = `next build`; `lint` = `eslint .`; `typecheck` = `next typegen && tsc --noEmit` (`next typegen` writes the route types that the generated `layout.tsx` needs, so typecheck passes on a fresh clone before the first build); `test` = `vitest run`; `test:integration` = `vitest run --config vitest.integration.config.ts`; `db:test` = `supabase test db`; `db:types` = `supabase gen types typescript --local > src/lib/database.types.ts`.
3.  `.nvmrc` (Create): `22`.
4.  `.gitignore` (Modify): Add `.env*.local`, `supabase/.branches`, and `supabase/.temp`. The generated file already ignores `node_modules`, `.next`, `next-env.d.ts`, and `*.tsbuildinfo`.
5.  `.env.example` (Create): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, `CRON_SECRET`. Real values stay in Vercel and `.env.local`. The build passes with placeholders. The integration test does not use this file (see item 55).
6.  `vitest.config.ts` (Create): Environment `node`, `include: ["src/**/*.test.ts"]`.
7.  `vitest.integration.config.ts` (Create): Environment `node`, `include: ["tests/**/*.test.ts"]`, `testTimeout: 60000`, `hookTimeout: 60000`.
8.  `vercel.json` (Create): `{"crons":[{"path":"/api/health","schedule":"0 3 * * *"}]}`. One daily call (Hobby plan crons run at most once a day).

### Phase B: Database

Exit: `npx supabase start && npm run db:test` pass. (`supabase test db` runs against the running local stack; `supabase db reset` re-applies migrations and `seed.sql`.)

9.  `supabase/config.toml` (Generate, then edit): Run `npx supabase init`, then set `[auth] site_url = "http://localhost:3000"`; `[auth.email] enable_signup = true`, `enable_confirmations = true`, `otp_length = 6`, `otp_expiry = 600`, `max_frequency = "60s"`; `[auth.email.template.confirmation]` and `[auth.email.template.magic_link]` each with a `subject` and a `content_path` pointing at the matching file in `supabase/templates/`; `[auth.hook.before_user_created] enabled = true` with `uri = "pg-functions://postgres/public/hook_restrict_email_domain"`; `[auth.rate_limit] sign_in_sign_ups = 1000` so the integration test is not throttled. `email_sent` is not set locally because it applies only when custom SMTP is enabled; it is a hosted setting (see the README).
10. `supabase/templates/confirmation.html` and `supabase/templates/magic_link.html` (Create): Short emails that show `{{ .Token }}` as the sign-in code.
11. `supabase/migrations/<timestamp>_schema.sql` (Create with `npx supabase migration new schema`): Postgres enums `organiser_status`, `event_status`, `registration_status`, `notification_type`. Tables:
    *   `profiles(id uuid primary key references auth.users on delete cascade, email text not null, organiser_status organiser_status not null default 'none')` with a unique index on `lower(email)`.
    *   `events(id uuid primary key default gen_random_uuid(), organiser_id uuid not null references profiles(id), title text not null, description text not null default '', location text not null, starts_at timestamptz not null, capacity int not null, status event_status not null default 'active', cancelled_reason text, cancelled_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now())` with checks `capacity >= 1`, `char_length(trim(title)) between 1 and 120`, `char_length(trim(location)) between 1 and 200`, `char_length(description) <= 2000`.
    *   `registrations(id uuid primary key default gen_random_uuid(), event_id uuid not null references events(id), student_id uuid not null references profiles(id), status registration_status not null default 'registered', registered_at timestamptz not null default now(), cancelled_at timestamptz, unique (event_id, student_id))`.
    *   `notify_requests(event_id uuid references events(id), student_id uuid references profiles(id), primary key (event_id, student_id))`.
    *   `notifications(id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id), event_id uuid not null references events(id), type notification_type not null, message text not null, created_at timestamptz not null default now(), read_at timestamptz)` plus a partial unique index on `(user_id, event_id, type) where read_at is null`.
    *   Indexes: `events(starts_at)`, `registrations(student_id)`, `registrations(event_id, status)`, `notifications(user_id, read_at)`.
    *   A trigger function (security definer, pinned search path) inserts a `profiles` row with `organiser_status = none` after a row is added to `auth.users`. `update_event`, `cancel_event`, and `reassign_event` set `updated_at`.
12. `supabase/migrations/<timestamp>_auth_domain.sql` (Create): The `public.hook_restrict_email_domain` function described in the Sign-in section, with `grant execute` to `supabase_auth_admin` and `revoke execute` from `authenticated`, `anon`, and `public`.
13. `supabase/migrations/<timestamp>_views_rls.sql` (Create):
    *   View `events_with_seats` with the columns in the Data model, created with `security_invoker` unset (owner rights). Accepted: Supabase's lint warns about this view type, and the README says why.
    *   Enable row-level security on the five tables and create the policies exactly as written in the Access rules section.
    *   `revoke all on all tables in schema public from anon, authenticated`, then `alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated`.
    *   Grant back to `authenticated`: `select` on `events`, `registrations`, `notify_requests`, `notifications`, `profiles`, and `events_with_seats`; `insert (organiser_id, title, description, location, starts_at, capacity)` on `events`; `delete` on `notify_requests`; `update (read_at)` on `notifications`. The select grant on `events` also lets an insert return its row.
    *   `service_role` keeps its default table grants. The integration test relies on this.
14. `supabase/migrations/<timestamp>_functions.sql` (Create): The eight functions with the signatures, guard order, errors, and notification text from the Technical Plan. Each is security definer with a pinned search path, locks the event row where the Functions section says so, and writes notifications in the same transaction. The one-unread rule is written as `insert ... on conflict (user_id, event_id, type) where read_at is null do update set message = excluded.message, created_at = now()`. At the end of the file:
    *   `revoke execute on all functions in schema public from public, anon, authenticated, service_role`.
    *   `alter default privileges for role postgres revoke execute on functions from public`.
    *   `alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, service_role`.
    *   Grant `execute` to `authenticated` on `register_for_event`, `cancel_registration`, `notify_me`, `update_event`, `cancel_event`, and `get_participants`. Grant `execute` to `anon` and `authenticated` on `get_public_event`. Grant nothing on `reassign_event`.
    *   The revoke does not touch the Auth Hook, because its grant belongs to `supabase_auth_admin`, which is not in the revoke list.
15. `supabase/seed.sql` (Create): Runs on every local `supabase db reset` and never in production. It does four things.
    *   Enables pgTAP: `create extension if not exists pgtap with schema extensions`.
    *   Creates the `tests` schema with the test helpers (item 16) and grants `usage` on the schema to `authenticated` and `anon`, and `execute` on its functions to `authenticated`, `anon`, and `postgres`.
    *   Inserts `auth.users` rows directly (so the profile trigger runs; direct inserts skip the Auth Hook) with fixed UUIDs and emails: students `student1@student.com`, `student2@student.com`, `student3@student.com` (ids `00000000-0000-0000-0000-0000000000a1` to `...a3`); approved organiser `organiser@student.com` (`...b1`); revoked organiser `revoked@student.com` (`...b2`). It then updates `profiles.organiser_status` for the last two.
    *   Inserts sample events: two upcoming events from the approved organiser (one of them full), and one upcoming event from the revoked organiser.
    *   Developers sign in as a seed user with `signInWithOtp` and read the code in Mailpit. Tests build their own fixtures with their own UUIDs and never count or assert on all rows in a table, so seed rows do not affect them.
16. Test helpers (in `supabase/seed.sql`, schema `tests`): `tests.create_user(email text) returns uuid` (inserts an `auth.users` row, which fires the profile trigger), `tests.authenticate_as(user_id uuid)` (sets `request.jwt.claims` to `{"sub": "<id>", "role": "authenticated"}` and runs `set local role authenticated`), `tests.authenticate_as_anon()` (`set local role anon`), `tests.clear_auth()` (`reset role` and clears the claims), and `tests.make_started(event_id uuid)` (as `postgres`, sets `starts_at` into the past). Because they live in the seed, they are not shipped to production and each test file only needs `begin;`, `select plan(n);`, its assertions, `select * from finish();`, and `rollback;`.
17. `supabase/tests/database/seats_and_duplicates.test.sql` (Create): Register until full; register twice gives one row; cancel then re-register reuses the row and updates `registered_at`; register on a started or cancelled event is rejected; `seats_left` equals capacity minus registered; a revoked organiser's event still takes student registrations; cancel after start is rejected; cancel with no registration changes nothing.
18. `supabase/tests/database/permissions.test.sql` (Create): Every function and policy has a success case and a wrong-caller case (wrong organiser, a student, a `none` organiser, a revoked organiser). Also: a second `cancel_event` is rejected; a revoked organiser gets `not_approved` from `get_participants`; a non-owner gets `not_found`; `update_event` rejects cancelled and started events; `reassign_event` is not executable by `authenticated` or `anon`, rejects an unapproved target, and succeeds for an approved target when called as `postgres`; `anon` can execute only `get_public_event`, and `authenticated` can too; `anon` can read nothing from `events_with_seats`; a throwaway function created inside the test transaction is not executable by `anon` or `authenticated`; a user cannot create an event for another organiser; a `none` organiser cannot create an event; `read_at` is the only updatable notification column and `user_id` cannot be changed; direct writes to `registrations`, `profiles`, and event updates are denied; a student cannot read another user's registrations, requests, or notifications; `get_public_event` returns no student data and zero rows for a missing event; `get_participants` returns the expected columns for the owner.
19. `supabase/tests/database/notifications.test.sql` (Create): Capacity below the registered count is rejected with the count in `detail`. A capacity rise that frees a seat on a full event notifies `notify_requests` students and keeps their rows; a rise that frees none sends nothing. A cancel on a full event notifies. `notify_me` rejections (not full, registered, cancelled, started) and a repeat call. `cancel_event` rejects an empty reason and a 501-character reason, notifies each registered student once, and deletes `notify_requests`. A change to title, start time, or location notifies registered students once; a second change before the first is read updates the same row (the conflict path of the one-unread insert); a change to description or capacity alone sends nothing. `update_event` with an empty title raises `invalid_input`.
20. `supabase/tests/database/auth_domain.test.sql` (Create): The hook is called as `supabase_auth_admin`. `a@student.com` and ` A@Student.com ` return `{}`. `a@student.com.evil.io`, `a@evilstudent.com`, `a@other.com`, and `a+1@student.com` return the error object with `http_code` 400 and a message. The hook still works after the functions migration.

### Phase C: Shared code

Exit: with `npx supabase start` running, `npm run db:types` then `npm run typecheck && npm test` pass. Commit `src/lib/database.types.ts`.

21. `src/lib/database.types.ts` (Generated): Output of `npm run db:types`. View columns arrive nullable; `src/lib/events.ts` narrows them once.
22. `src/lib/events.ts` (Create): `type EventRow` with non-null fields, and `toEventRow(row)` that narrows a generated `events_with_seats` row.
23. `src/lib/supabase/server.ts` (Create): `createServerClient()` using cookies (awaited, as in current Next.js) for pages and route handlers.
24. `src/lib/supabase/client.ts` (Create): `createBrowserClient()` from `@supabase/ssr`, which also keeps the session cookies in sync.
25. `src/lib/supabase/proxy.ts` and `src/proxy.ts` (Create): The helper refreshes the session and reads the user with `getUser()`. `src/proxy.ts` exports `proxy` with a matcher that excludes `_next/static`, `_next/image`, `favicon.ico`, and image files. Rules:
    *   Signed-out users go to `/login`, except for `/login`, `/e/*`, and `/api/health`.
    *   A signed-in user on `/login` goes to `/my-events`.
    *   `/organiser/*` reads the caller's `organiser_status` from `profiles`; `none` goes to `/my-events`.
    *   The proxy is a convenience. The database functions are the real gate, so every page and handler still handles the mapped errors.
26. `src/lib/time.ts` (Create): `klToUtc(local: string): string` (a `datetime-local` value in Kuala Lumpur time to an ISO UTC string, using a fixed UTC+8 offset because there is no daylight saving), `utcToKlInput(iso: string): string`, and `formatKl(iso: string): string` (`DD Mon YYYY, HH24:MI`).
27. `src/lib/csv.ts` (Create): `toCsv(rows: string[][]): string` quotes fields and prefixes a quote to cells starting with `=`, `+`, `-`, `@`, a tab, or a carriage return.
28. `src/lib/errors.ts` (Create): `errorMessage(error: { message: string; details?: string | null; code?: string }): string` maps each code in the Function contract to its message. `details` is a JSON string and is parsed with `JSON.parse` to fill `{registered}`. A raw SQLSTATE `23514` maps to the `invalid_input` message. Unknown codes map to "Something went wrong. Try again."
29. `src/lib/time.test.ts` (Create): Kuala Lumpur to UTC round trips and the countdown edge at start time.
30. `src/lib/csv.test.ts` (Create): Quoting, commas, quotes, and each formula-prefix character.
31. `src/lib/errors.test.ts` (Create): Every code has a message, the count placeholder is filled from a JSON `details` string, and `23514` maps to the `invalid_input` message.

### Phase D: Pages and components

Exit: `npm run build` passes, and the manual checklist in the Verification Plan runs against `npx supabase start` and `npm run dev`. Stop the stack when done.

32. `src/app/layout.tsx` (Modify): Root layout with the header and viewport meta.
33. `src/app/not-found.tsx` and `src/app/error.tsx` (Create): Plain not-found and error pages.
34. `src/app/page.tsx` (Modify): Redirect signed-in students to `/my-events` and signed-out visitors to `/login`.
35. `src/app/login/page.tsx` (Create): Client page with two steps: send the code with `signInWithOtp`, then verify with `verifyOtp` and `type: 'email'`, then go to `/my-events`. Shows the error message returned by the Auth Hook.
36. `src/app/events/page.tsx` (Create): Reads upcoming rows from `events_with_seats` and passes them to `EventList`.
37. `src/app/events/[id]/page.tsx` (Create): Event detail with the Kuala Lumpur time, the countdown, the cancellation reason if cancelled, and the Register or Cancel button. `params` is awaited.
38. `src/app/my-events/page.tsx` (Create): As described in Screens.
39. `src/app/e/[id]/page.tsx` (Create): Public share page using `get_public_event`, called with the server client (works for both signed-out and signed-in visitors). `generateMetadata` sets `og:title` and `og:description` (date and seats left), with no image. Shows "Sign in to register" to signed-out visitors and a link to `/events/{id}` to signed-in ones.
40. `src/app/organiser/page.tsx` (Create): The organiser's events with registered count and seats left, and the revoked banner.
41. `src/app/organiser/events/new/page.tsx` (Create): Create form.
42. `src/app/organiser/events/[id]/page.tsx` (Create): Edit form, participant table, Export CSV link, and the Cancel event button that opens the dialog. A non-owner gets `notFound()`; a revoked owner is redirected to `/organiser`. A failed `get_participants` call renders the mapped error message in place of the table.
43. `src/app/organiser/events/[id]/participants.csv/route.ts` (Create): Calls `get_participants`, returns `text/csv` with the filename `participants-<event id>-<YYYY-MM-DD>.csv` and times formatted `YYYY-MM-DD HH:mm` in Kuala Lumpur time, and returns 404 when the function raises `not_found` or `not_approved`. A signed-out request is redirected to `/login` by the proxy.
44. `src/app/api/health/route.ts` (Create): Returns 401 unless the `Authorization` header is `Bearer $CRON_SECRET`. Calls `get_public_event` with the nil UUID `00000000-0000-0000-0000-000000000000` using a plain `@supabase/supabase-js` client created with the anon key (no session). Zero rows means healthy and returns 200. Any thrown error returns 500.
45. `src/components/Header.tsx` (Create): Navigation (the organiser link shows when `organiser_status` is `approved` or `revoked`) and the bell.
46. `src/components/NotificationBell.tsx` (Create): Shows the count of all unread notifications (a separate count query) and the latest 20 notifications, newest first. Polls every 60 seconds. Updates `read_at` on the caller's own notification when its link is clicked.
47. `src/components/EventList.tsx` (Create): Client component that takes the event rows and filters them in the browser by title and location. Renders `EventCard` for each row.
48. `src/components/EventCard.tsx` (Create): Shared card for the list and "My events".
49. `src/components/RegisterButton.tsx` and `src/components/NotifyMeButton.tsx` (Create): Client components that call `register_for_event`, `cancel_registration`, and `notify_me` with `supabase.rpc`, delete the caller's own `notify_requests` row to remove a request, disable while pending, show the mapped error, and call `router.refresh()` on success.
50. `src/components/Countdown.tsx` (Create): Shows "Xd Xh Xm", ticks every 30 seconds, and switches to "Started" at the start time. Display only. The functions enforce the cutoff.
51. `src/components/EventForm.tsx` (Create): Shared create and edit form. It uses a `datetime-local` input, converts Kuala Lumpur time to UTC, and validates in the browser a non-empty title and location, the length limits, a future start, and capacity of at least 1 (the database repeats the checks and returns `invalid_input`). Create inserts into `events` and redirects to `/organiser/events/{id}`. Edit calls `update_event` with all fields and shows `registered_count` beside the capacity field.
52. `src/components/CancelEventDialog.tsx` (Create): Calls `cancel_event` with `supabase.rpc`. Step 1 explains the action. Step 2 shows "N registered students will be notified", requires the reason (up to 500 characters, trimmed), and requires typing the event title. The match ignores case and surrounding spaces.
53. `src/components/ParticipantTable.tsx` (Create): Name, email, and registration time.
54. `README.md` (Replace the generated file): Sections:
    *   Local setup (`npx supabase start`, `npm install`, `npm run dev`) and how to read sign-in codes in Mailpit (`http://localhost:54324`) using the seed users.
    *   Approving or revoking an organiser in the dashboard.
    *   Moving a revoked organiser's event with `reassign_event`, with a copy-paste call using `uuid` ids from the SQL editor.
    *   Email: the custom SMTP provider, the `email_sent` rate limit (a hosted setting that applies with custom SMTP), the two templates with `{{ .Token }}`, and enabling the Auth Hook, all in the dashboard.
    *   Production: `npx supabase link`, `npx supabase db push`, Vercel environment variables, and `CRON_SECRET`.
    *   Keep-alive: the daily cron intends to stop the free project pausing; check the Vercel cron logs when students report errors.
    *   Backups: `pg_dump` before each production migration.
    *   The accepted Supabase lint warning for `events_with_seats`.

### Phase E: Integration test

Exit: `npx supabase start && npm run test:integration` passes, 20 times in a row (`for i in $(seq 20); do npm run test:integration || exit 1; done`).

55. `tests/concurrency.test.ts` (Create): Reads `API_URL`, `ANON_KEY`, and `SERVICE_ROLE_KEY` from `supabase status -o env` (it does not use `.env.example`). Per run, with a unique run id:
    *   As `service_role`: create an organiser with the Auth admin `createUser` (`org-<run>@student.com`, confirmed, password), set its `profiles.organiser_status` to `approved`, and insert an event with capacity 1 and a future start owned by that organiser. Create 20 students (`s<n>-<run>@student.com`, no `+`) the same way.
    *   Sign the 20 students in with a password and call `register_for_event` from all 20 in parallel. Assert exactly one registration and `seats_left = 0`.
    *   Second case: one student calls it 10 times in parallel; assert one row.
    *   Third case: two concurrent `update_event` calls that both change the location leave one unread `event_changed` row per registered student.
    *   Cleanup, as `service_role`, in this order: `registrations`, `notify_requests`, `notifications`, `events`, then the users through the admin `deleteUser` (profiles cascade). Cleanup runs in `afterAll` even when assertions fail.

### Verification Plan

*   **Compilation/Build**: `npm run build`
*   **Unit Tests**: `npm test` (time, CSV, errors). These need no running services.
*   **Database Tests**: `npx supabase start && npm run db:test`
*   **Integration Tests**: `npm run test:integration` with the stack running (last-seat concurrency and concurrent edits).
*   **Static Analysis & Linting**: `npm run lint` and `npm run typecheck`
*   **Test Coverage Requirement**: Every database function and every direct-write policy has at least one success case and one wrong-caller case. The integration test passes 20 times in a row.
*   **Manual check, against local Supabase** (see the Critical User Journeys section), at a 375 px phone width and a desktop width, signing in as seed users with codes from Mailpit. Expected results:
    *   CUJ 1: card shows "registered" and `seats_left` drops by one, then returns after cancel; a double press leaves one registration.
    *   CUJ 3: a full event shows "Notify me"; after another student cancels, the bell shows "A seat is open for {title}".
    *   CUJ 4: a capacity below the registered count shows the count; a higher capacity is accepted.
    *   CUJ 5: the event shows "Cancelled" with the reason; each registered student has one bell notification.
    *   CUJ 7: a revoked organiser's page shows the banner and no edit or participant actions.
    *   CUJ 8: the CSV matches the participant table; a different organiser gets a not-found page.
    *   CUJ 2 and CUJ 6 are covered by the integration test and the pgTAP notification tests.
    *   After each step, the seat count on the card matches the participant list.

--------------------------------------------------------------------------------

*Drafted with EGM*
