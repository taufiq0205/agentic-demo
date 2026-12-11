# Stage 9: Implementation Readiness Test

Target: `docs/designs/student-event-registration.md`, DetailedRange lines 301 to 384.
Reviewers: `egm-implementation-readiness`, `egm-codebase-details` (standard: implementation-readiness-standard; it checked Supabase, Next.js, and Vercel public docs), `egm-style`.

**Verdict: not ready.** The feature spec is consistent. The plan fails the Zero-Decision Rule: it has no phases, and many files leave signatures, error encoding, schema, and test setup to the implementer.

## Blockers

1. **No phasing or checkpoints** (readiness 1, codebase 10). The plan is a flat list of 47 files. Needed: phases that each end buildable and testable, each with an exit command. Ordering problems: `database.types.ts` is generated from migrations and `npm run build` fails without it; pgTAP needs all four migrations; the concurrency test needs a running local Supabase. Suggested phases: A scaffold (build passes), B migrations plus seed plus pgTAP (`supabase db reset && supabase test db` passes), C generated types plus `src/lib`, D pages and components, E Vitest and concurrency test.
2. **Function signatures, return shapes, and error mechanism undefined** (readiness 2). `update_event(event_id, ...)` has no parameter list and no rule for detecting a change. No return types. `get_participants` and `get_public_event` have no output columns, and no behaviour for a missing ID. How errors are raised is not stated, so `errors.ts` cannot be written.
3. **Error codes incomplete, and not valid SQLSTATEs** (readiness 3, codebase 4). Only five codes exist. Missing: event cancelled, not full, already registered, reason missing or over 500 characters, already cancelled, past `starts_at`, new organiser not approved, unauthenticated. A Postgres SQLSTATE is exactly 5 characters, so `event_full` and similar must go in `MESSAGE`, `DETAIL`, or `HINT`; the plan must say which field `supabase.rpc` returns and how the current count for `capacity_below_registered` is carried. No user-facing text per code.
4. **`middleware.ts` is deprecated in Next.js 16** (codebase 1). The current docs rename it to `proxy.ts` exporting `proxy` (v16.0.0). The plan pins no Next.js version and gives no `config.matcher` (static assets, `/api/health`, `/e/*`). Function-level checks stay the real gate because Server Function POSTs can skip the proxy.
5. **Auth Hook contract unspecified** (codebase 2). The hook must be `(event jsonb) returns jsonb`, read the email at `event->'user'->>'email'`, return `{}` to allow and `{"error": {"http_code": 400, "message": "..."}}` to reject (not `raise exception`). Registration is `[auth.hook.before_user_created]` with a `pg-functions://postgres/public/<fn>` URI locally and the dashboard in production. The documented grant pattern revokes `execute` from `authenticated`, `anon`, and `public`. The login page must show the message from `signInWithOtp`.
6. **Default-privileges instruction is ineffective for `PUBLIC`** (codebase 3). `ALTER DEFAULT PRIVILEGES ... IN SCHEMA` can only add grants. Removing the implicit `EXECUTE` for `PUBLIC` needs `ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` without `IN SCHEMA`; the schema-scoped form removes Supabase's explicit grants to `anon`, `authenticated`, `service_role`. Also, `REVOKE ... ON ALL FUNCTIONS` cannot exclude one function; the hook survives only because `supabase_auth_admin` is not among the revoked roles. Add a pgTAP case that creates a throwaway function and asserts `anon` cannot execute it.

## Majors

7. **Notification message text not specified** (readiness 4). Exact templates for `event_cancelled`, `event_changed`, `seat_available`; time format and timezone inside stored messages; whether the cancellation reason is included.
8. **Schema detail missing** (readiness 5). Column types, nullability, defaults, foreign keys and `ON DELETE`, `citext` vs `lower(email)` unique index vs trigger, named indexes, enum vs text-plus-check, `updated_at` maintenance, and the profile trigger being security definer.
9. **UI read model undefined** (readiness 6). Columns of `events_with_seats` (description, location, status, `cancelled_reason`, `starts_at`, seats left); how the "registered" badge is computed; the "My events" query (past and cancelled shown?); organiser participant count.
10. **Privilege SQL under-specified** (readiness 7, codebase 12). Exact grant and revoke list per object, sequences, Supabase's `supabase_admin` defaults, which reads are granted back, `SELECT` needed on the inserted `events` row for `return=representation`, view with `security_invoker` unset or false and the accepted Supabase lint warning, `service_role` keeping table grants for tests.
11. **Test setup undefined** (readiness 8, codebase 7, 8). pgTAP needs `set local role authenticated` plus `request.jwt.claims` to make `auth.uid()` work; name a helper (Basejump `supabase_test_helpers` or a shared `supabase/tests/00_helpers.sql`) and the test folder (documented layout is `supabase/tests/database/`). Each file needs pgTAP extension, `begin`, `plan(n)`, `rollback`. The hook test must call the function as `supabase_auth_admin`. The concurrency test needs 20 signed-in users (admin `createUser` plus password sign-in, and whether the hook applies), where keys come from (`supabase status -o env`), cleanup between runs, a loop script for "20 consecutive runs", and separate `test` and `test:integration` scripts because concurrency needs `supabase start`.
12. **Toolchain unpinned** (readiness 9, codebase 9). No versions for Node, Next.js, React, Tailwind (v3 and v4 differ), or Vitest; no package manager or lockfile. Next.js 16 removed `next lint`, so `lint` must be `eslint .` with `eslint-config-next`. `db:types` and `db:test` script bodies and `typecheck` (`tsc --noEmit`) are missing. Generated view columns are nullable. Page `params` and `cookies()` are async in current Next.js.
13. **Supabase config values missing** (readiness 10). OTP expiry, OTP length, send rate limits, the hook config key; production settings are dashboard-only and must be in the README. `config.toml` should be generated by `supabase init` then edited.
14. **Email template missing** (codebase 6). Supabase templates default to links. Both "Confirm signup" and "Magic Link" templates must include `{{ .Token }}` for a typed code, locally in `config.toml` and in the hosted dashboard. `verifyOtp` needs `type: 'email'`.
15. **Middleware and routing incomplete** (readiness 11, codebase 11). Redirect target for `none` status on `/organiser`, how `organiser_status` is read per request (a `profiles` query), behaviour on `/login` when signed in, matcher exclusions, unauthenticated `participants.csv` behaviour, revoked organiser on `/organiser/events/[id]`.
16. **Health endpoint and cron incomplete** (readiness 12, codebase 5). Cron schedule expression and `vercel.json` shape, placeholder UUID, what `get_public_event` returns for a missing ID, how a database error is told apart, `CRON_SECRET` check (Vercel sends `Authorization: Bearer $CRON_SECRET`; not in `.env.example`). Hobby crons run at most once a day.
17. **Test coverage thinner than the stated requirement** (readiness 13). Missing: register on a revoked organiser's event, cancel after start and no-registration no-op, `notify_me` rejections and repeat, `cancel_event` reason limits and `notify_requests` deletion, `reassign_event` success, `get_public_event` returns no student data, cross-user reads, `get_participants` owner columns, concurrent one-unread index. No tests for `errors.ts`, the CSV route, or pages. Manual E2E has no expected-result checklist; CUJ 2 and 6 are covered by pgTAP and the concurrency test.
18. **Unit and UI behaviours undefined** (readiness 14, codebase 11). `time.ts` approach (fixed UTC+8 offset or `formatToParts`), `datetime-local` input, countdown format and tick, bell list size and ordering and mark-read behaviour, form validation and redirect, title match case-sensitivity in the cancel dialog, text filter client-side or query, where the registered count in `EventForm` comes from, Open Graph image for the share card.
19. **Style (style 1 to 4).** Coverage scope differs between item 15 and the Verification bullet; "20 consecutive runs" has no procedure; item 36, 12, 15, 5, and 20 are overlong run-on items (use lists); "clear codes" is subjective (say "stable codes"); "one-unread rule" is used in item 12 without a reference.

## Nits

20. Component paths omit the `src/components/` prefix; add full paths. Missing from the file list: `package-lock.json`, `src/app/not-found.tsx`, an error boundary. (readiness 15)
21. Line 188 says all functions except `reassign_event` read `auth.uid()`, but `get_public_event` is anonymous. (readiness 16)
22. No production command to apply migrations (`supabase link`, `supabase db push`); the Auth Hook and SMTP are dashboard settings, not `config.toml`. (readiness 17)
23. Migration filenames `0001_*.sql` vs CLI timestamps (not verified); use `supabase migration new`. (codebase 14)
24. `reassign_event` argument types should be `uuid`. (codebase 16)
25. Wording: "Standard Next.js ... configuration" (item 2), "clear message", "Mobile-first spacing and type scale", named indexes, "The workspace has no code yet", "Not run in production" caveat, item 20 and 5 as lists, CUJ references need a section name, concurrency test is an integration test. (style 5 to 10)

## Limits

Not verified: how `supabase test db` finds tests outside a `database/` folder, whether the hook fires for admin-API `createUser`, the Next.js 16 `next lint` removal, PostgreSQL default-privilege behaviour, the 5-character SQLSTATE rule (the last three are from background knowledge).

---

# Stage 9 re-audit (after the phased rewrite)

Reviewers: `egm-implementation-readiness`, `egm-codebase-details` (platform claims checked against public docs). Verdict: **not yet implementable without decisions.** Resolved from the first audit: phases, function contract and error codes, Next.js 16 `proxy`, Auth Hook contract (hook payload, return shape, `pg-functions://` URI, grants verified), privilege statements, `@tailwindcss/postcss`, cron header. Verified correct: `auth.uid()` inside the owner-rights view, the `supabase_auth_admin` grant surviving the function revoke, `vitest run --exclude`.

## Blockers

1. **`get_public_event` is granted to `anon` only.** In Supabase `authenticated` is not a member of `anon`. A signed-in student who opens a shared `/e/[id]` link queries as `authenticated` and gets `permission denied`. Grant it to both roles and add a pgTAP assertion for each. The plan also does not say which client `/api/health` uses.
2. **Phase A exit cannot pass.** `layout.tsx` and `page.tsx` are Phase D items, so `next build` and `tsc --noEmit` fail on an empty app. "Output of `create-next-app`" is not runnable in a directory that already holds `package.json` and other files, and it emits files no list names (`public/*.svg`, favicon, `next-env.d.ts`, a `README.md`). Move minimal stubs into Phase A, write out the config contents or the exact flags, and list the `.gitignore` entries `next-env.d.ts` and `*.tsbuildinfo`.
3. **`helpers.sql` breaks `supabase test db`.** Every `.sql` file in the folder runs as a test; a file without `plan()` fails, and each file is its own transaction so helpers do not persist. Files run in sorted order. Decide where helpers live (inline in each file, or a migration that ships a `tests` schema), and how pgTAP is enabled (`create extension if not exists pgtap with schema extensions`).
4. **`seed.sql` cannot run.** It inserts rows that reference `profiles`, which exist only after `auth.users` rows do, and the "Auth admin API script" runs after `db reset`. The script is not a listed file. Choose: seed `auth.users` directly in `seed.sql` with fixed UUIDs, or drop `seed.sql` for a listed `scripts/seed.ts`. State how a developer signs in locally (OTP codes arrive in the local Mailpit inbox, `localhost:54324`) and how tests cope with seed rows.
5. **The concurrency test is under-specified and the "20 in a row" exit likely fails.** It needs an organiser user with `organiser_status = approved` set through `service_role`. Cleanup fails on foreign keys with no `ON DELETE`; state the delete order (registrations, notify_requests, notifications, events, users) or the cascades. About 400 password sign-ins over 20 runs hit the local `sign_in_sign_ups` limit (default 30 per 5 minutes per IP); raise it or mint sessions without sign-in. Pick one source of keys (`.env.example` vs `supabase status -o env`). `vitest.config.ts` needs `testTimeout`, `node` environment, and explicit `include` globs.

## Majors

6. Guard order and error precedence are not defined (cancelled vs started, non-owner vs not approved, missing event). `get_participants` says "not found" in prose but the code table has `not_approved`.
7. Table `CHECK` failures (SQLSTATE 23514) have no error code, so they show "Something went wrong". An empty title or location has no check although item 50 says the database repeats the browser check. Add `invalid_input` and non-empty checks, and say whether the reason limit is measured after trimming.
8. RLS policies are prose. Write each `create policy` with name, command, role, `USING`, and `WITH CHECK` (the `notifications` update needs both so `user_id` cannot change).
9. "Two concurrent updates leave one unread row" cannot be a pgTAP test (one session). Test the `INSERT ... ON CONFLICT (user_id, event_id, type) WHERE read_at IS NULL DO UPDATE` path sequentially and move concurrency to Phase E.
10. Toolchain: no package list (`typescript`, `@types/*`, `tailwindcss`, `postcss`, `vitest`, `eslint`, `eslint-config-next`), no `engines` field, and the Supabase CLI is not assigned.
11. `config.toml` keys are not named: `[auth.email]` signup and confirmation settings, template `content_path` and `subject`, `auth.email.otp_length`, `auth.email.otp_expiry`, `auth.email.max_frequency` (local default 1s vs the 60 seconds in Sign-in), `[auth] site_url`. `auth.rate_limit.email_sent` applies only with SMTP enabled.
12. Test helper privileges: the default-privileges revoke makes later `postgres`-created functions (the `tests.*` helpers) not executable by `authenticated`. Grant `USAGE` on schema `tests` and `EXECUTE` explicitly, add an `anon` switch helper, and say how a started event is created for tests (insert as `postgres`, then backdate `starts_at`). pgTAP temp-table access after a role switch may need grants (not confirmed in docs).
13. Return values: Functions text says `register_for_event` returns the existing registration and `cancel_registration` returns the current state, but the signatures table says nothing is returned.
14. The `/events` text filter needs a client component (`src/components/EventList.tsx`); none is listed.
15. Organiser page access: a non-owner on `/organiser/events/[id]` should get `notFound()`; a revoked owner passes the proxy and needs a stated behaviour (redirect to `/organiser` or read-only); `get_participants` errors need a render rule.
16. Phase C's `npm run db:types` needs `supabase start`; say so in the exit line.

## Nits

17. Proxy: choose `getUser()` or `getClaims()`. 18. `time.ts`, `csv.ts`, `errors.ts`, `events.ts` have no function signatures, and `error.details` is a JSON string needing `JSON.parse`. 19. Ordering and display details: past events on `/my-events` and `/events`, bell unread count scope, CSV time format and filename, redirect after `verifyOtp`. 20. `updated_at` is set by `update_event`, `cancel_event`, and `reassign_event`. 21. Phase D exit is a manual checklist. 22. "All files below are new" is wrong for scaffold output (`.gitignore`, `README.md`, `tsconfig.json`, `supabase/config.toml`).

## Limits

How `supabase test db` selects and orders files was not confirmed in documentation. The `pg_temp` grant point is unconfirmed.

The skill's re-audit allowance for Stage 9 is used.

---

# Resolution of the Stage 9 re-audit

Status: resolved by the author's edits; the Stage 9 re-audit allowance is used, so these fixes were not re-reviewed.

* Blockers 1 to 5: `get_public_event` granted to `anon` and `authenticated`; Phase A runs `create-next-app` at the root and lists its output; the test helpers and pgTAP setup live in `supabase/seed.sql` (local only) so test files need no setup file; seed users are inserted into `auth.users` with fixed UUIDs and read via Mailpit; the integration test has its own setup, cleanup order, a raised local sign-in limit, and its own Vitest config.
* Majors 6 to 16: guard order and `invalid_input` added to the Function contract; policies written as SQL; the concurrency test case moved to Phase E; full package list and `engines`; `config.toml` keys named; test helper privileges stated; all functions return nothing; `EventList.tsx` added; organiser page access defined; Phase C exit needs `supabase start`.
* Nits 17 to 22: `getUser()`, module signatures, display and ordering rules, `updated_at` owners, and the generated-file wording.

Unverified by any reviewer: how `supabase test db` orders files, the `pg_temp` grant point for pgTAP after a role switch, whether the Auth Hook runs for admin-created users, and the exact `create-next-app` output files. The implementer should check these in Phase A and B.
