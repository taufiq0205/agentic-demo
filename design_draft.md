# Student Event Registration System

*   **Author:** Muhammad Taufiq
*   **Status:** Proposed
*   **Date:** 2026-12-12

--------------------------------------------------------------------------------

## Overview

A web app where about 100 students browse events, register, and cancel. Organisers, approved by an admin, create and manage their own events and see who registered. Each event card shows the remaining seats and a "registered" badge when the student is signed up. The interface works on phones and desktops.

## The Problem

Events are announced on social media and sign-ups are collected through Google Forms. With many events running, a student cannot tell which ones they have already signed up for. Organisers get a separate form and sheet per event, and nothing stops a form from accepting more people than there are seats.

The proposed solution is one app with one list of events, one record of each student's registrations, and one seat count per event that cannot go wrong when two students register at the same moment.

## Goals

*   Every event shows an accurate remaining-seat count, including when two students register for the last seat at the same time.
*   A student sees at a glance which events they are registered for: a "registered" badge on each event card, and a "My events" page sorted by date.
*   A student cannot register twice for the same event.
*   Students register and cancel any time before the event starts. Full events show as full and cannot be registered.
*   Students sign in with a verified `student.com` email.
*   Admin-approved organisers create, update, and cancel only their own events. They set the date and time, and the capacity. They can see the participant list and export it as CSV.
*   Capacity cannot be set below the current number of registrations. Raising it is allowed.
*   Cancelling an event needs two confirmations and a written reason. The event stays visible as "cancelled" with the reason, and registered students get a bell notification.
*   Students can press "Notify me" on a full event and get a bell notification when a seat opens or capacity is raised.
*   Each event has a public link that shows title, date, and seats left, so organisers can share it on social media.
*   The interface is modern and responsive.

## Non-Goals

*   Email or push notifications. The bell icon is the only channel.
*   A waitlist with automatic promotion. "Notify me" covers this need.
*   Recording which student viewed which event.
*   A built-in admin screen for approving organisers. The admin changes a flag in the database.
*   Search and filter beyond a date-sorted list and a text box.
*   Payments, ticketing, QR check-in, and attendance tracking.
*   Importing old Google Form data.

## Open Questions

None. Four assumptions were stated in the Technical Plan and approved by the author without changes:

*   Organisers and the admin also use `student.com` emails.
*   Students can still register and cancel on a frozen event. Only the organiser-side edit and cancel actions are frozen.
*   Re-registering after cancelling reuses the old registration row.
*   The bell polls every 60 seconds instead of using Supabase Realtime.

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
*   **Then**: The student gets a bell notification linking to the event.

### CUJ 4: Organiser creates and manages an event

*   **Given**: An approved organiser is signed in.
*   **When**: The organiser creates an event with a future start time and a capacity, then later changes the capacity.
*   **Then**: The event is listed. A capacity below the current registrations is rejected with a message showing the current count. A higher capacity is accepted and "Notify me" students are notified.

### CUJ 5: Organiser cancels an event

*   **Given**: An organiser owns an event with registered students.
*   **When**: The organiser chooses Cancel, confirms twice, and enters a reason.
*   **Then**: The event is marked "cancelled" and stays visible with the reason. Each registered student gets a bell notification. Another organiser cannot cancel this event.

### CUJ 6: Organiser is revoked

*   **Given**: An organiser has upcoming events with registrations.
*   **When**: The admin revokes the organiser.
*   **Then**: Their upcoming events are frozen. They stay visible with registrations kept, and nobody can edit or cancel them until the admin restores the organiser or reassigns the events.

### CUJ 7: Organiser exports participants

*   **Given**: An organiser owns an event with registrations.
*   **When**: The organiser opens the participant list and presses Export CSV.
*   **Then**: The organiser downloads a CSV of the registered students. An organiser who does not own the event gets "not found".

## Technical Plan (Architecture)

**Stack (chosen by the author):** Supabase (Auth, Postgres, row-level security) with a Next.js App Router front end hosted on Vercel.

All writes go through Postgres functions. The browser and Next.js never insert or update `events`, `registrations`, or `notifications` directly. Row-level security allows reads only. Each function checks who is calling, locks what it changes, writes the change, and writes the notifications in one transaction. This puts the seat count, duplicate rule, and ownership rule in one place that every screen shares.

```text
Browser (Next.js pages, Vercel)
   |  supabase-js with the user's session
   v
Supabase Auth  --email one-time code, domain must be student.com-->  auth.users
   |
   v
Postgres
   tables:    profiles, events, registrations, notify_requests, notifications
   views:     events_with_seats (capacity minus active registrations)
   functions: register_for_event, cancel_registration, create_event,
              update_event, cancel_event, get_participants, mark_read
   RLS:       read-only access; no direct writes from clients
```

### Data model

| Table | Columns | Rules |
| :--- | :--- | :--- |
| `profiles` | `id` (= auth user id), `email`, `role` (`student`, `organiser`, `admin`), `organiser_status` (`none`, `pending`, `approved`, `revoked`) | Email is lower-cased and unique. The admin sets `role` and `organiser_status` in the Supabase dashboard. No sign-up path creates an admin or organiser. |
| `events` | `id`, `organiser_id`, `title`, `description`, `location`, `starts_at` (UTC), `capacity`, `status` (`active`, `cancelled`), `cancelled_reason`, `cancelled_at`, `cancelled_by`, `created_at`, `updated_at` | `capacity >= 1`. `starts_at` must be in the future when created or changed. Events are never deleted. |
| `registrations` | `id`, `event_id`, `student_id`, `status` (`registered`, `cancelled`), `created_at`, `cancelled_at` | `UNIQUE(event_id, student_id)`. Cancelling sets `status = cancelled`. Registering again flips it back. |
| `notify_requests` | `event_id`, `student_id` | `UNIQUE(event_id, student_id)`. A row is deleted when its notification is sent. |
| `notifications` | `id`, `user_id`, `event_id`, `type`, `message`, `event_title` (snapshot), `created_at`, `read_at` | `type` is one of `event_cancelled`, `event_changed`, `seat_available`. |

Remaining seats are never stored. The view `events_with_seats` returns `capacity - count(registrations where status = 'registered')`.

### Functions (all run as security definer; each reads the caller from `auth.uid()`)

*   **`register_for_event(event_id)`**: Lock the event row (`SELECT ... FOR UPDATE`). Reject if the event is cancelled, has started, or is full. Insert the registration, or flip a cancelled one back to `registered`. A repeat call for an already registered student returns the existing registration. Delete the student's `notify_requests` row for this event.
*   **`cancel_registration(event_id)`**: Lock the event row. Reject if `now() >= starts_at`. Set the registration to `cancelled`. If the event was full before this cancel, write a `seat_available` notification for every `notify_requests` row on the event, then delete those rows.
*   **`create_event(...)`**: Caller must have `organiser_status = approved`. Validates future `starts_at` and `capacity >= 1`.
*   **`update_event(event_id, ...)`**: Caller must own the event and be `approved`. Lock the event row. Reject if the new capacity is below the registered count, and return the current count in the error. If the event was full and capacity rises, notify `notify_requests` students as above. If `starts_at`, `location`, or `title` changed, write an `event_changed` notification for each registered student.
*   **`cancel_event(event_id, reason)`**: Caller must own the event and be `approved`. The reason is required (1 to 500 characters). Set `status = cancelled` and store reason, time, and caller. Write an `event_cancelled` notification for each registered student. Delete the event's `notify_requests` rows. The two confirmations are screen steps. The server enforces the reason.
*   **`get_participants(event_id)`**: Returns registered students (name part of email, email, registration time). Returns "not found" if the caller does not own the event, so a probing organiser cannot tell the event exists.
*   **`mark_read(notification_id)`**: Sets `read_at` on a notification owned by the caller.

Ownership is checked inside each function with `events.organiser_id = auth.uid()`, never from a value sent by the client. A revoked or pending organiser fails the `approved` check, which is what freezes their events.

### Access rules (row-level security)

*   `events`, `events_with_seats`: any signed-in user can read. Nobody can write directly.
*   `registrations`: a student reads only their own rows. Organisers read participants only through `get_participants`.
*   `notifications`, `notify_requests`: a user reads only their own rows.
*   `profiles`: a user reads only their own row.
*   The public share page reads one event through a function that returns title, start time, status, and seats left, and nothing about students.

### Sign-in

Supabase Auth with email one-time codes. A trigger on `auth.users` rejects any address that, after trimming and lower-casing, does not end with exactly `@student.com`. This blocks look-alike domains such as `student.com.evil.io`. Code sends are rate-limited by Supabase settings.

### Screens (Next.js App Router)

*   `/login`: enter email, enter code.
*   `/events`: date-sorted event cards, text box filter, remaining seats, "registered" badge, "Full" label, "Notify me" button on full events.
*   `/events/[id]`: event detail with absolute date, time, and timezone (Asia/Kuala_Lumpur) first and a countdown second. Register and Cancel buttons.
*   `/my-events`: the student's registrations, upcoming first, then past. Landing page after sign-in.
*   `/e/[id]`: public share page with title, date, seats left, and a preview card for social media. A "Sign in to register" button.
*   `/organiser`: the organiser's events. `/organiser/events/new` and `/organiser/events/[id]` for create, edit, participant list, and the cancel flow. `/organiser/events/[id]/participants.csv` is a route handler that calls `get_participants` and returns CSV.
*   Header bell: unread count, list of notifications that link to events. Fetched on page load and every 60 seconds.
*   Times are entered in Asia/Kuala_Lumpur, stored in UTC, and shown in Asia/Kuala_Lumpur. Cancel buttons hide once the event starts, and the server rejects late requests regardless.
*   Layout is mobile-first with Tailwind CSS: one column on phones, a card grid on larger screens.

### Event states

`active` and upcoming, `active` and full (derived from seats), `cancelled`, and past (`starts_at` has passed). Past events move to the history list. Registration and cancellation close at `starts_at`.

### Risks to watch

*   A function that forgets the ownership check leaks other organisers' participants. Each function gets a test that calls it as the wrong user.
*   Free-tier Supabase projects pause after inactivity. A weekly scheduled request, or a paid plan, avoids a paused database.
*   Security-definer functions skip row-level security, so each one must set a fixed `search_path` and validate its inputs.

## Alternatives Considered

### Alternative A: View tracking with "notify viewers when capacity is lowered"

*   **Pros**: Reaches interested students without any action from them.
*   **Cons**: Records which identifiable student opened which event, with no retention or consent rule. "Opened" is unclear (bots and page prefetch would count). Lowering capacity gives non-registered viewers nothing to act on.
*   **Reason for Rejection**: Rejected by author: privacy cost and an inverted trigger. The opt-in "Notify me" button covers the real need (a seat opens or capacity rises) and needs no tracking table.

### Alternative B: Hard delete of cancelled events

*   **Pros**: Simpler data. No "cancelled" state to display.
*   **Cons**: Removes the registrations and the reason that students need to see, and the records needed to send notifications.
*   **Reason for Rejection**: Rejected by author: students must still see "cancelled, with reason" in their list. Events are marked cancelled and kept.

### Alternative C: Stored seat counter on the event

*   **Pros**: One column read, no count query.
*   **Cons**: Can drift from real registrations after a failed write or a missed update, which breaks the one success measure (accurate seat count).
*   **Reason for Rejection**: Rejected by author: remaining seats are derived from registrations inside one locked transaction.

### Alternative D: Waitlist with automatic promotion

*   **Pros**: A freed seat goes to the next student with no race to refresh.
*   **Cons**: Needs a queue, a promotion step, and rules for students who do not respond.
*   **Reason for Rejection**: Rejected by author: too much for about 100 users. "Notify me" gives the same signal with one small table.

### Alternative E: Custom API (Node/TypeScript plus Postgres)

*   **Pros**: All logic is in code that is easy to unit test.
*   **Cons**: More to build and host: authentication, sessions, and a server to maintain.
*   **Reason for Rejection**: Rejected by author: Supabase Auth and Postgres functions cover the same rules with less code to maintain.

### Alternative F: Single Next.js app with server actions and an ORM

*   **Pros**: One codebase and one deploy.
*   **Cons**: Auth, database hosting, and permissions are all separate choices to build. Server actions are harder to test in isolation as logic grows.
*   **Reason for Rejection**: Rejected by author: Supabase supplies auth and the database in one service.

### Alternative G: Email notifications alongside the bell

*   **Pros**: Reaches students who do not open the app.
*   **Cons**: Needs an email sender, templates, and delivery handling.
*   **Reason for Rejection**: Rejected by author for now: scope is the bell icon only. The `notifications` table lets email be added later.

### Alternative H: Built-in admin screen for approving organisers

*   **Pros**: No database access needed to approve someone.
*   **Cons**: Adds screens and states (pending, rejected, revoked) for a few organisers per term.
*   **Reason for Rejection**: Rejected by author: the admin changes `organiser_status` in the Supabase dashboard.

## Non-Functional Requirements

*   **Security and privacy:** All writes go through Postgres functions that read the caller from `auth.uid()`. Every function that touches an event checks ownership and returns "not found" on a mismatch. Security-definer functions set a fixed `search_path`. The service-role key is never sent to the browser. The cancellation reason and all user text are escaped when rendered. CSV cells that begin with `=`, `+`, `-`, or `@` are prefixed with a quote so spreadsheets do not run them as formulas. Participant emails are visible only to the event's organiser.
*   **Performance:** About 100 users and a few events per week. No caching or queues are needed. Event lists are one query on `events_with_seats`.
*   **Rollout and rollback:** Run the old Google Form and the app in parallel for one event, then retire the form. Migrations are forward-only SQL files. Before each production migration, take a Supabase backup. Vercel keeps previous deployments for rollback.

--------------------------------------------------------------------------------

### Future Improvements

*   **Email notifications:** Send the same `notifications` rows by email.
*   **Calendar export:** A downloadable `.ics` file per event.
*   **Admin screen:** An approval queue for organisers if the dashboard flag becomes a chore.
*   **Waitlist:** Automatic promotion if "Notify me" proves too slow in practice.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

The workspace has no code yet, so every file below is new. Language is TypeScript. Styling is Tailwind CSS. Database tests use pgTAP through the Supabase CLI.

### Target Files to Create/Modify

#### Project setup

1.  `package.json` (Create): Next.js (App Router), React, TypeScript, Tailwind CSS, `@supabase/supabase-js`, `@supabase/ssr`, Vitest. Scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `db:test`, `db:types`.
2.  `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs` (Create): Standard Next.js TypeScript, Tailwind, and lint configuration. Strict mode on.
3.  `.env.example` (Create): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (tests only), `NEXT_PUBLIC_SITE_URL`. Real values stay in Vercel and `.env.local`.
4.  `.gitignore` (Create): Ignore `.env*.local`, `node_modules`, `.next`, Supabase local volumes.
5.  `README.md` (Create): Local setup (`supabase start`, `npm run dev`), how to make the first admin and approve an organiser in the dashboard, the weekly keep-alive note, and the deploy steps for Vercel and Supabase.
6.  `vitest.config.ts` (Create): Test runner config for unit and concurrency tests.

#### Database (`supabase/`)

7.  `supabase/config.toml` (Create): Local Supabase settings. Email one-time-code sign-in on, sign-ups restricted by the domain trigger, OTP expiry and send rate limits set.
8.  `supabase/migrations/0001_schema.sql` (Create): Enums (`user_role`, `organiser_status`, `event_status`, `registration_status`, `notification_type`) and the tables `profiles`, `events`, `registrations`, `notify_requests`, `notifications` with the constraints in the Technical Plan (`UNIQUE(event_id, student_id)`, `capacity >= 1`, lower-cased unique email). Indexes on `events(starts_at)`, `registrations(student_id)`, `registrations(event_id, status)`, `notifications(user_id, read_at)`. A trigger creates a `profiles` row for each new auth user with `role = student`.
9.  `supabase/migrations/0002_auth_domain.sql` (Create): Trigger on `auth.users` that rejects any email not ending with exactly `@student.com` after trim and lower-case.
10. `supabase/migrations/0003_views_rls.sql` (Create): View `events_with_seats`. Row-level security on every table with the read-only rules from the Technical Plan. Revoke insert, update, and delete on all tables from `anon` and `authenticated`.
11. `supabase/migrations/0004_functions.sql` (Create): The seven functions (`register_for_event`, `cancel_registration`, `create_event`, `update_event`, `cancel_event`, `get_participants`, `mark_read`) plus `get_public_event(event_id)` for the share page. Each is security definer with a fixed `search_path`. Each locks the event row where it changes seats. Notifications are written in the same transaction. Errors use clear codes (`event_full`, `event_started`, `capacity_below_registered`, `not_found`, `not_approved`) that the UI maps to messages.
12. `supabase/seed.sql` (Create): Local development data only: one admin, one approved organiser, three students, and sample events including a full one. Not run in production.
13. `supabase/tests/seats_and_duplicates.test.sql` (Create): pgTAP. Register until full, register twice (one row), cancel then re-register (same row), register on a started or cancelled event (rejected), remaining seats equals capacity minus registered.
14. `supabase/tests/permissions.test.sql` (Create): pgTAP. For each function, call as the wrong organiser, a student, a pending organiser, and a revoked organiser, and assert "not found" or "not approved". A student cannot read another student's registrations, and direct inserts and updates are denied.
15. `supabase/tests/capacity_and_notifications.test.sql` (Create): pgTAP. Capacity below registered count is rejected with the current count. Raising capacity on a full event notifies and removes `notify_requests` rows. A cancel on a full event notifies. `cancel_event` requires a reason and notifies every registered student once. Date or location change notifies registered students.
16. `supabase/tests/auth_domain.test.sql` (Create): pgTAP. `a@student.com` and ` A@Student.com ` are accepted. `a@student.com.evil.io`, `a@evilstudent.com`, and `a@other.com` are rejected.

#### Shared code (`src/lib/`)

17. `src/lib/supabase/server.ts` (Create): Server-side Supabase client using cookies, for pages, actions, and route handlers.
18. `src/lib/supabase/client.ts` (Create): Browser client for the bell polling.
19. `src/lib/supabase/middleware.ts` and `src/middleware.ts` (Create): Refresh the session on each request. Redirect signed-out users to `/login` for everything except `/login` and `/e/[id]`. Redirect non-organisers away from `/organiser`.
20. `src/lib/database.types.ts` (Create, generated): Types produced by `supabase gen types` so function names and columns are checked at build time.
21. `src/lib/time.ts` (Create): `toUtcFromKualaLumpur`, `formatKualaLumpur`, and `msUntil`. Uses the `Asia/Kuala_Lumpur` zone through `Intl`.
22. `src/lib/csv.ts` (Create): Builds a CSV string, quotes fields, and prefixes a quote to cells starting with `=`, `+`, `-`, or `@`.
23. `src/lib/errors.ts` (Create): Maps database error codes to the plain-language messages shown to users.

#### Server actions (`src/app/actions/`)

24. `src/app/actions/registrations.ts` (Create): `register`, `cancelRegistration`, `notifyMe`, `removeNotifyMe`. Each calls the matching database function and revalidates the affected pages.
25. `src/app/actions/events.ts` (Create): `createEvent`, `updateEvent`, `cancelEvent`. Converts Kuala Lumpur input to UTC before calling the function. `cancelEvent` requires the reason field and the confirmation phrase from the second confirm step.
26. `src/app/actions/notifications.ts` (Create): `markRead`.

#### Pages and routes (`src/app/`)

27. `src/app/layout.tsx` and `src/app/globals.css` (Create): Root layout with the header, viewport meta, and Tailwind base styles. Mobile-first spacing and type scale.
28. `src/app/page.tsx` (Create): Redirect signed-in students to `/my-events` and signed-out visitors to `/login`.
29. `src/app/login/page.tsx` and `src/app/login/actions.ts` (Create): Two steps: send code to the email, then verify the code. Shows a clear message for non-`student.com` addresses.
30. `src/app/events/page.tsx` (Create): Date-sorted card grid from `events_with_seats` with a text filter. Cards show seats left, "registered" badge, "Full", "Cancelled", and the Notify me button.
31. `src/app/events/[id]/page.tsx` (Create): Event detail with the absolute Kuala Lumpur time, the countdown, the cancellation reason if cancelled, and the Register or Cancel button.
32. `src/app/my-events/page.tsx` (Create): The student's registrations, upcoming first with countdowns, then past events. Cancel button on upcoming ones.
33. `src/app/e/[id]/page.tsx` (Create): Public share page. Uses `get_public_event` and sets Open Graph tags (title, date, seats left) for social previews. Shows "Sign in to register".
34. `src/app/organiser/page.tsx` (Create): The organiser's events with status and seats. Shows a "pending approval" message to pending organisers and a "frozen" label on events of a revoked organiser.
35. `src/app/organiser/events/new/page.tsx` (Create): Create form.
36. `src/app/organiser/events/[id]/page.tsx` (Create): Edit form, participant table, Export CSV link, and the Cancel event button that opens the two-step dialog.
37. `src/app/organiser/events/[id]/participants.csv/route.ts` (Create): Calls `get_participants`, returns `text/csv` with a download filename. Returns 404 when the caller does not own the event.

#### Components (`src/components/`)

38. `Header.tsx` (Create): Navigation by role and the bell.
39. `NotificationBell.tsx` (Create): Unread count, dropdown list with links to events, polls every 60 seconds, marks items read on open.
40. `EventCard.tsx` (Create): Shared card for the list and "My events".
41. `RegisterButton.tsx`, `NotifyMeButton.tsx` (Create): Buttons that disable while pending and show the mapped error message ("Sorry, this event just filled up").
42. `Countdown.tsx` (Create): Client countdown that switches to "Started" at the start time. Display only. The server enforces the cutoff.
43. `EventForm.tsx` (Create): Shared create and edit form. On edit, shows the current registered count beside the capacity field.
44. `CancelEventDialog.tsx` (Create): Step 1 explains the action. Step 2 shows "N registered students will be notified", requires the reason (up to 500 characters), and requires typing the event title before the button enables.
45. `ParticipantTable.tsx` (Create): Name, email, and registration time.

#### Tests

46. `src/lib/time.test.ts` (Create): Kuala Lumpur to UTC round trips and the countdown edge at start time.
47. `src/lib/csv.test.ts` (Create): Quoting, commas, quotes, and the formula-prefix rule.
48. `tests/concurrency.test.ts` (Create): Against local Supabase, 20 parallel `register_for_event` calls for an event with 1 seat from 20 students. Asserts exactly one registration and remaining seats of 0. A second case registers the same student 10 times in parallel and asserts one row.

### Verification Plan

*   **Compilation/Build**: `npm run build`
*   **Unit Tests**: `npm test` (time, CSV, concurrency)
*   **Database Tests**: `supabase db reset && supabase test db` (seats, duplicates, permissions, capacity, notifications, domain)
*   **Static Analysis & Linting**: `npm run lint` and `npm run typecheck`
*   **Test Coverage Requirement**: Every database function has at least one success test and one wrong-user test. The last-seat concurrency test passes on 20 consecutive runs.
*   **E2E/Integration (manual, against local Supabase)**: Run CUJ 1 to CUJ 7 by hand on a phone-width window and a desktop window. Confirm the seat count on the card matches the participant list after each step.

--------------------------------------------------------------------------------

*Drafted with EGM*
