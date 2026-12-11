# Stage 6: Comprehension Test

Target: `docs/designs/student-event-registration.md` (FeatureRange lines 1 to 260, DetailedRange lines 261 to 344). Reviewer: `egm-comprehension` (Mode: REVIEW, no document standard, no extra context).

## What this proposes

The document proposes a web app for about 100 students. They browse events, register, and cancel. Approved organisers create, edit, cancel and export participant lists for their own events. Students get in-app bell notifications when an event changes or is cancelled, and when a seat opens on an event they asked to be told about.

The stack is Supabase (Auth, Postgres, row-level security) with a Next.js App Router front end on Vercel. All writes that affect seats or notifications go through eight security-definer Postgres functions that lock the event row. Three simple writes use plain row-level security policies. Remaining seats are derived from a view and never stored.

Sign-in uses email one-time codes, restricted to `@student.com` by a Supabase "before user created" Auth Hook. The admin has no screen. They set roles in the Supabase dashboard or SQL editor.

The implementation plan lists about 47 new files and a pgTAP, Vitest and manual verification plan.

## How the existing system works, per this document

The existing system is Google Forms plus social media posts. There is one form and one sheet per event, so students cannot see what they have registered for. Nothing stops a form from accepting more people than there are seats.

The document says the workspace has no code yet, so nothing else exists. Supabase and Vercel are assumed to be available. Whether a Supabase project, a Vercel account or a school mail server already exists is not stated.

## Findings

No Blockers. Every section could be paraphrased.

1. **Major. "Decisions Taken During Drafting".** It says four assumptions "were stated in the Technical Plan and approved". The Technical Plan no longer contains that list, so a reader cannot tell where the assumptions were stated. The `student.com` rule for all accounts is also stated in two places.
2. **Major. "Frozen" events (Decisions, CUJ 7, Technical Plan).** "Frozen" is used as a state and a UI label but never defined. It has no column and is not in Event states. A reader must infer it means "the owner's `organiser_status` is not `approved`". The admin's cancel path appears only two sections later.
3. **Major. CUJ 4 vs. `update_event`.** CUJ 4 says a higher capacity notifies "Notify me" students. `update_event` says to notify only if the event was full and capacity rises. It is also not stated whether a rise that leaves the event full counts.
4. **Major. Signed-out access.** `events` is readable by "any signed-in user", but `/e/[id]` and `/api/health` are public. The doc does not say `anon` is granted execute on `get_public_event`, and the "revoke from `anon`" step does not say it is granted back.
5. **Major. "Notify me" lifecycle.** The request ends on register or remove, and `cancel_event` deletes it. It is unclear what happens when a student cancels their own registration, and whether a student with a `cancelled` registration row counts as "already registered" in `notify_me`.
6. **Major. "Notify me" UI state.** Nothing says where the remove control appears or what the button shows after a request exists.
7. **Major. Profiles and Auth Hook.** The hook is named without a link. `profiles` is read-only for users, yet a trigger creates profiles. How the first admin and organisers get their role is only in the README task.
8. **Major. Keep-alive.** The weekly cron is "decided by the author" but absent from the decisions list. The schedule is not given. It is not stated that the health call counts as database activity.
9. **Major. Collapse rule.** `update_event` says "same collapse rule" without naming it where defined. The `notifications` table has only `created_at` and `read_at`, so "update its timestamp" has no field.
10. **Major. Errors by function.** `get_participants` does not say whether it requires `approved` status, so it is unclear whether a revoked organiser can still view or export participants. The doc does not say which functions return "not found" and which "not approved".
11. **Nit. `events_with_seats`.** It is not stated whether the view runs with owner or invoker rights, which decides whether it can count `registrations` rows under RLS.
12. **Nit. "Modern and responsive".** Not testable. Verification only checks phone and desktop widths.
13. **Nit. "Open Questions: None" and the date.** Points above are open. The date 2026-12-12 is unexplained.
14. **Nit. Notifications roles.** `notifications.user_id` is generic, but only students receive notifications. The bell shows for all roles in `Header.tsx` with no explanation.
15. **Nit. "The one success measure".** Alternative C refers to a success measure, but the document has no section naming it. The reasons for choosing Supabase over Alternatives E and F are thin.
16. **Nit. Middleware public routes.** `/` is not in the public list. File 26 redirects signed-out visitors to `/login`, so the order of middleware and page redirect is unclear.
