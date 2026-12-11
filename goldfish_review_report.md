# Goldfish Annotated Review Report (Stage 9)

**Target:** `docs/designs/student-event-registration.md` (DetailedRange, lines 301-384)
**Source:** `implementation_readiness_report.md` (findings 1 to 25, merged into 14 issues below).
**Status:** resolved (auto accept)
(The Stage 7 report is kept as `goldfish_review_report_stage7.md`.)

Legend: PROPOSE FIX = valid, fix proposed with the concrete values I will write. ESCALATE = needs a fact only the author has. DECLINE = Nit, recorded. Nothing is contested: each finding is something an implementer would hit. The fixes below make design choices the reviewers said the plan must settle; the choices are listed so you can change any before accepting.

## Escalated

None. Every open item can be settled with a stated default. Your answer is only needed if you disagree with one.

## Proposed fixes

### [Issue 1] [readiness 1, codebase 10] - Severity: Blocker - Phasing
*   **AI Suggestion:** PROPOSE FIX
*   **Justification:** The plan is a flat list of 47 files with order and exit checks left to the implementer.
*   **Proposed Edit:** Location: start of "Target Files to Create/Modify". Group the existing items into five phases, each ending with an exit command:
    *   Phase A, scaffold (project setup items): `npm run lint && npm run typecheck && npm run build` pass on the empty app.
    *   Phase B, database (migrations, seed, pgTAP): `supabase db reset && supabase test db` pass.
    *   Phase C, shared code: run `npm run db:types` and commit `database.types.ts`; then `npm run typecheck && npm test` pass.
    *   Phase D, pages and components: `npm run build` passes and the manual CUJ checklist runs.
    *   Phase E, integration: `supabase start && npm run test:integration` passes, 20 times in a row using `for i in $(seq 20); do npm run test:integration || exit 1; done`.

### [Issue 2] [readiness 2, 3; codebase 4; style 3] - Severity: Blocker - Function contract and errors
*   **AI Suggestion:** PROPOSE FIX
*   **Justification:** `errors.ts` and every call site need exact signatures and one error mechanism.
*   **Proposed Edit:** Location: new subsection "Function contract" in the Technical Plan after Functions, and item 12 and item 24 reference it.
    *   Error mechanism: every failure is `raise exception using errcode = 'P0001', message = '<code>', detail = '<json or empty>'`. The browser reads `error.message` for the code and `error.details` for the detail.
    *   Codes: `not_authenticated`, `not_found`, `not_approved`, `event_cancelled`, `event_started`, `event_full`, `event_not_full`, `already_registered`, `capacity_below_registered` (detail `{"registered": N}`), `reason_required` (empty or over 500 characters), `already_cancelled`, `starts_at_in_past`, `target_not_approved`.
    *   Signatures (all `uuid` ids): `register_for_event(p_event_id)`, `cancel_registration(p_event_id)`, `notify_me(p_event_id)` return void. `update_event(p_event_id, p_title text, p_description text, p_location text, p_starts_at timestamptz, p_capacity int)` returns void; all fields are always sent, and changes are detected by comparing to stored values. `cancel_event(p_event_id, p_reason text)` returns void. `reassign_event(p_event_id uuid, p_new_organiser_id uuid)` returns void. `get_participants(p_event_id)` returns table `(display_name text, email text, registered_at timestamptz)`, where `display_name` is the part of the email before `@`. `get_public_event(p_event_id)` returns table `(id uuid, title text, starts_at timestamptz, status event_status, seats_left int)` with zero rows for a missing id. `get_participants` raises `not_found` for a non-owner.
    *   Messages in `errors.ts`: `event_full` "Sorry, this event just filled up"; `event_started` "This event has already started"; `event_cancelled` "This event was cancelled"; `capacity_below_registered` "Capacity cannot be below the {registered} students already registered"; `reason_required` "Enter a reason (up to 500 characters)"; `already_registered` "You are already registered"; `event_not_full` "This event still has seats"; `starts_at_in_past` "Choose a start time in the future"; `not_approved` and `not_found` "You cannot do that"; `not_authenticated` "Sign in to continue"; `already_cancelled` "This event is already cancelled"; `target_not_approved` shown only in the SQL editor.

### [Issue 3] [codebase 1; readiness 11; style] - Severity: Blocker - Next.js proxy and routing
*   **AI Suggestion:** PROPOSE FIX
*   **Justification:** Next.js 16 renamed `middleware` to `proxy`. Rules for redirects and the matcher are incomplete.
*   **Proposed Edit:** Location: items 1, 20, 31 to 37. Pin Next.js 16 and name the file `src/proxy.ts` exporting `proxy`, with `src/lib/supabase/proxy.ts` for the session helper. Matcher excludes `_next/static`, `_next/image`, `favicon.ico`, and image files. Rules: refresh the session; signed-out users go to `/login` unless the path is `/login`, `/e/*`, or `/api/health`; a signed-in user on `/login` goes to `/my-events`; `/organiser/*` reads the caller's `organiser_status` from `profiles` and sends `none` to `/my-events`. The proxy is a convenience: the database functions are the real gate. `participants.csv` for a signed-out request redirects to `/login`. A revoked organiser sees the organiser pages with a banner "Your organiser access is not active"; edit and participant actions are hidden, and a direct call returns the mapped error.

### [Issue 4] [codebase 2, 6] - Severity: Blocker/Major - Auth Hook and email template
*   **AI Suggestion:** PROPOSE FIX
*   **Proposed Edit:** Location: items 8, 10, 17, 27 and Sign-in section.
    *   Hook: `public.hook_restrict_email_domain(event jsonb) returns jsonb`. It reads `event->'user'->>'email'`, trims and lower-cases it, returns `{}` to allow, and returns `{"error": {"http_code": 400, "message": "Use your student.com email"}}` to reject (also rejects `+` in the local part). Register it with `[auth.hook.before_user_created]` `enabled = true`, `uri = "pg-functions://postgres/public/hook_restrict_email_domain"`. In production, enable it in the dashboard. Grant `execute` to `supabase_auth_admin` and revoke it from `authenticated`, `anon`, and `public`.
    *   The login page shows `error.message` from `signInWithOtp`.
    *   Email templates: edit both "Confirm signup" and "Magic Link" so each includes `{{ .Token }}`. Locally through `[auth.email.template.confirmation]` and `[auth.email.template.magic_link]` with files under `supabase/templates/` (add those two files to the list). In production, paste them in the dashboard. `verifyOtp` is called with `type: 'email'`.
    *   Config values: OTP length 6, `otp_expiry = 600` (seconds), `[auth.rate_limit] email_sent = 30` (per hour, local default), sign-in code resend interval 60 seconds.

### [Issue 5] [codebase 3, 12; readiness 7] - Severity: Blocker/Major - Privilege SQL
*   **AI Suggestion:** PROPOSE FIX
*   **Proposed Edit:** Location: items 11 and 12. Replace the prose with this sequence.
    *   0003 (tables and views): `revoke all on all tables in schema public from anon, authenticated`; `alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated` (removes Supabase's default grants); then grant back: `select` on `events`, `profiles` (own row via policy), `registrations`, `notify_requests`, `notifications`, and `events_with_seats` to `authenticated`; `insert (organiser_id, title, description, location, starts_at, capacity)` on `events`; `delete` on `notify_requests`; `update (read_at)` on `notifications`. `events_with_seats` is created with `security_invoker` unset (owner rights) and `select` revoked from `anon`. An accepted Supabase lint warning for that view is noted in the README. `service_role` keeps its default table grants (tests rely on them). The `events` insert policy plus its `select` grant also covers `return=representation`.
    *   0004 (functions, at the end): `revoke execute on all functions in schema public from public, anon, authenticated, service_role`; `alter default privileges for role postgres revoke execute on functions from public`; `alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, service_role`. The hook keeps its grant because it is granted to `supabase_auth_admin`, which is not in the revoke list. Then `grant execute` to `authenticated` on the six user-facing functions (`register_for_event`, `cancel_registration`, `notify_me`, `update_event`, `cancel_event`, `get_participants`), and to `anon` on `get_public_event`. `reassign_event` gets no grant.
    *   pgTAP: a test creates a throwaway function inside the test transaction and asserts `anon` and `authenticated` cannot execute it.

### [Issue 6] [readiness 4] - Severity: Major - Notification text
*   **AI Suggestion:** PROPOSE FIX
*   **Proposed Edit:** Location: Technical Plan, `notifications` rule and item 12. Templates (times formatted `DD Mon YYYY, HH24:MI` in `Asia/Kuala_Lumpur`): `event_cancelled`: "{title} was cancelled. Reason: {reason}". `event_changed`: "{title} now starts {starts_at} at {location}". `seat_available`: "A seat is open for {title}". The bell links to `/events/{event_id}`.

### [Issue 7] [readiness 5; style 7] - Severity: Major - Schema
*   **AI Suggestion:** PROPOSE FIX
*   **Proposed Edit:** Location: item 9. Add a column table: `profiles(id uuid pk references auth.users on delete cascade, email text not null, organiser_status organiser_status not null default 'none')` with `unique (lower(email))` index; `events(id uuid pk default gen_random_uuid(), organiser_id uuid not null references profiles(id), title text not null, description text not null default '', location text not null, starts_at timestamptz not null, capacity int not null check (capacity >= 1), status event_status not null default 'active', cancelled_reason text, cancelled_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now())` with the length checks; `registrations(id uuid pk, event_id uuid not null references events, student_id uuid not null references profiles, status registration_status not null default 'registered', registered_at timestamptz not null default now(), cancelled_at timestamptz, unique (event_id, student_id))`; `notify_requests(event_id, student_id, primary key (event_id, student_id))`; `notifications(id uuid pk, user_id uuid not null references profiles, event_id uuid not null references events, type notification_type not null, message text not null, created_at timestamptz not null default now(), read_at timestamptz)` plus the partial unique index. Enums are Postgres enums. Indexes: `events(starts_at)`, `registrations(student_id)`, `registrations(event_id, status)`, `notifications(user_id, read_at)`. `updated_at` is set by the functions. The profile trigger function is security definer with a pinned search path. Migration files are created with `supabase migration new` (timestamped names replace `0001` to `0004`).

### [Issue 8] [readiness 6] - Severity: Major - UI read model
*   **AI Suggestion:** PROPOSE FIX
*   **Proposed Edit:** Location: item 11 and page items. `events_with_seats` columns: `id, organiser_id, title, description, location, starts_at, capacity, status, cancelled_reason, registered_count, seats_left, is_registered, is_requested`, where `is_registered` and `is_requested` use `auth.uid()` inside the view to check the caller's own rows. `/events` shows upcoming events (active and cancelled, cancelled ones labelled), sorted by `starts_at`; the text filter matches title and location in the browser. `/my-events` queries `events_with_seats where is_registered`, upcoming first, then past; cancelled events the student was registered for stay visible with the reason. `/organiser` shows the organiser's events with `registered_count` and `seats_left`. `EventForm` reads `registered_count` from the same view.

### [Issue 9] [readiness 8; codebase 7, 8; style 1] - Severity: Major - Tests and verification
*   **AI Suggestion:** PROPOSE FIX
*   **Proposed Edit:** Location: items 14 to 17, 45 to 47, Verification Plan.
    *   Move pgTAP files to `supabase/tests/database/` and add `00_helpers.test.sql`-style setup via a shared `supabase/tests/database/helpers.sql` (`tests.create_user(email)`, `tests.authenticate_as(user_id)` that sets `request.jwt.claims` and `set local role authenticated`, `tests.clear_auth()`). Each file starts with `begin;` and `select plan(n);` and ends with `select * from finish(); rollback;`. Tests build their own fixtures. The hook test calls the hook as `supabase_auth_admin`.
    *   Add the missing cases from the readiness list: revoked organiser's event still takes student registrations; cancel after start rejected; cancel with no registration is a no-op; every `notify_me` rejection and repeat call; reason empty and 501 characters; `cancel_event` deletes `notify_requests`; capacity rise without a freed seat sends nothing; past `starts_at` on change rejected; `reassign_event` success; `get_public_event` returns no student data; cross-user reads of registrations, requests, and notifications return nothing; `get_participants` owner columns; the one-unread index under two concurrent updates.
    *   Scripts: `test` runs Vitest unit files only. `test:integration` runs `tests/concurrency.test.ts` and needs `supabase start`; it reads URL and keys from `supabase status -o env`, creates 20 students with the admin `createUser` (confirmed `student.com` emails), signs them in with a password, creates a fresh event per run, and cleans up after. Add a unit test for `errors.ts` and one for the CSV route output.
    *   Verification Plan wording: one coverage scope ("every function and every direct-write policy has a success case and a wrong-caller case") used in item 15 and in the plan; concurrency is an integration test; the manual checklist lists expected seat counts for CUJ 1, 3, 4, 5, 7, 8 (CUJ 2 and 6 are covered by pgTAP and the integration test).

### [Issue 10] [readiness 9; codebase 9, 13, 14, 15; style 5] - Severity: Major - Toolchain
*   **AI Suggestion:** PROPOSE FIX
*   **Proposed Edit:** Location: items 1 to 6. Node 22 LTS, npm, `package-lock.json` committed; Next.js 16, React 19, TypeScript 5, Tailwind CSS 4 (`@tailwindcss/postcss` in `postcss.config.mjs`, `@import "tailwindcss"` in `globals.css`, no `tailwind.config`), Vitest, `eslint` with `eslint-config-next`. Scripts: `dev` = `next dev`, `build` = `next build`, `lint` = `eslint .`, `typecheck` = `tsc --noEmit`, `test` = `vitest run --exclude tests/**`, `test:integration` = `vitest run tests`, `db:test` = `supabase test db`, `db:types` = `supabase gen types typescript --local > src/lib/database.types.ts`. `config.toml` comes from `supabase init`, then the listed keys are edited. Page `params` and `cookies()` are awaited (async in current Next.js). Generated view columns are treated as nullable and narrowed in one helper.

### [Issue 11] [readiness 12; codebase 5; style 2] - Severity: Major - Health route and cron
*   **AI Suggestion:** PROPOSE FIX
*   **Proposed Edit:** Location: items 3, 7, 36. `vercel.json`: `{"crons":[{"path":"/api/health","schedule":"0 3 * * *"}]}`. The route calls `get_public_event` with the nil UUID `00000000-0000-0000-0000-000000000000`; zero rows means healthy, and a thrown error returns 500. It checks `Authorization: Bearer $CRON_SECRET` and returns 401 otherwise; add `CRON_SECRET` to `.env.example` and the Vercel settings. Wording: "intended to prevent the free-tier project from pausing"; the README tells the operator to check Vercel cron logs when students report errors.

### [Issue 12] [readiness 14; codebase 11; style 6, 8] - Severity: Major - UI behaviours
*   **AI Suggestion:** PROPOSE FIX
*   **Proposed Edit:** Location: items 22, 38 to 44. `time.ts`: Kuala Lumpur is a fixed UTC+8 with no daylight saving, so convert with a fixed offset. The form uses `datetime-local`. Countdown shows "Xd Xh Xm" and ticks every 30 seconds, switching to "Started". Bell shows the latest 20 notifications, newest first, polls every 60 seconds, and marks an item read when its link is clicked. `EventForm` validates title, location, a future start, and capacity of at least 1 in the browser (the database repeats the checks) and redirects to `/organiser/events/{id}` after create. The cancel dialog matches the typed title exactly, ignoring case and surrounding spaces. Share page sets `og:title`, `og:description` (date and seats left), and no image (text-only preview). Phone width for checks is 375 px.

### [Issue 13] [readiness 15, 16, 17; codebase 16; style 9] - Severity: Nit worth doing - Paths and rollout
*   **AI Suggestion:** PROPOSE FIX
*   **Proposed Edit:** Use full `src/components/...` paths. Add `package-lock.json`, `src/app/not-found.tsx`, `src/app/error.tsx`, and the two `supabase/templates/*.html` files to the list. State that `get_public_event` is the other function without a caller check. Add production steps to the README item: `supabase link`, `supabase db push`, enable the Auth Hook and templates and SMTP in the dashboard, set Vercel environment variables. `reassign_event` ids are `uuid`. Reword "The workspace has no code yet, so every file below is new" as "All files below are new." Break items 5, 12, 15, and 20 into sub-bullets. Name the CUJ section in the Verification Plan.

## Declined (Nits, recorded)

*   **[Issue 14]** style 9 "Not run in production" caveat on the seed file: DECLINE (the seed is under `supabase/seed.sql`, which the CLI runs only locally; the README states it). Style 8 "mobile-first spacing" wording: handled by Issue 12's 375 px width.
