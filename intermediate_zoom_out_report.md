# Stage 8: Intermediate Zoom Out Review

Target: `docs/designs/student-event-registration.md` (full file, after Comprehension and Critic edits). Reviewer: `egm-zoom-out` (standard: zoom-out-standard).

## Verdict: PASS with changes. No Blockers, 4 Majors, 6 Nits.

Context check passes. Reuse check: the workspace has no source code; the platform features used (Auth Hook, RLS, column grants, Vercel Cron, Instant Rollback) are the standard mechanisms.

## Stage 5 Majors: status

| Earlier Major | Status |
| :--- | :--- |
| Two layers on one data path | Stays fixed. |
| Missing `notify_me`, `get_public_event`, and the `event_changed` goal | Stays fixed. |
| Everything is a security-definer function | Stays fixed (three direct RLS writes, Alternative L). |
| SMTP dependency and non-standard hook | Stays fixed (provider is an Open Question). |
| Altitude drop in the Implementation Plan | Partly fixed. The 47-file inventory and test-case lists remain (Nit 5). |

Stage 5 Nits: `pending` removed, countdown is a Goal, CUJ 7 names `reassign_event`, keep-alive chosen. Still open: `cancelled_by` and the typed-title confirmation.

## Findings

### Major

1. **"Privileged session" path in `cancel_event`, `reassign_event`, `get_participants`.**
   * Detection is unspecified. Inside a security-definer function `current_user` is the function owner, so `current_user = 'postgres'` would pass for every caller. The check must use `session_user` or JWT claims, and the doc does not say which.
   * It contradicts the grants: "privileged" includes `service_role`, but `EXECUTE` is granted to `authenticated` only, so `service_role` cannot call these through the API.
   * The signed-in `role = admin` branch is dead. The admin works in the SQL editor. The branch adds a path and a test matrix for a caller who never uses it, and is the only thing that gives `profiles.role` a purpose.
   * `cancelled_by` has no value for a privileged session because `auth.uid()` is null. The doc does not say what is stored.
   * Simpler shape: drop the signed-in-admin branch and the `service_role` wording. Do not grant the admin-only functions to `authenticated` or `anon`, so the grants are the caller check. The admin path in `get_participants` is unnecessary because the admin can `SELECT` in the SQL editor.
2. **`reassign_event` is over-built and contradicts the Goals.**
   * It sends `event_changed` to every registered student, but title, start time, and location do not change, so students get a notice identical to the previous state. This conflicts with the Goal's definition of `event_changed`.
   * The admin already works in the SQL editor, where one `UPDATE events SET organiser_id = ...` does the same job. The only extra is the "target is approved" check, which an admin can make by hand.
   * Recommendation: drop the function, its fan-out, and its tests; keep a README snippet. That leaves seven functions. If it stays, add guards for cancelled and started events and remove the notification.
3. **Grants have ordering and default-privilege gaps.**
   * Item 11 (`0003`) revokes `EXECUTE` on functions, but the functions are created in item 12 (`0004`), so the revoke covers nothing. Move the grants to 0004 or set default privileges.
   * Supabase grants new `public` functions and tables to `anon`, `authenticated`, and `service_role` through default privileges. `REVOKE ... FROM PUBLIC` does not undo that. The doc says "revoke from everyone" without naming roles.
   * The reader rights of `events_with_seats` are unstated. Invoker-rights would count only the caller's own `registrations` rows under RLS and break the seat count. Owner-rights bypasses RLS and Supabase's default grant exposes it to `anon`. Fix: state owner-rights, add an explicit `REVOKE SELECT ... FROM anon` to item 11, and add a pgTAP assertion for the anon read.
4. **The collapse rule is defined twice and applied to two types.** `seat_available` only bumps `created_at`; `event_changed` rewrites the message and bumps `created_at`. State one rule once: one unread notification per (student, event, type), update its message and `created_at`, else insert. Also say "a capacity rise that frees at least one seat".

### Nit

5. The Implementation Plan lists every config and component file, and items 15 and 16 enumerate test cases in prose. Name modules and test suites with their purpose, move case lists to the Verification Plan. Keep the error-code list and the concurrency test.
6. Alternatives I to K record decisions nobody contested. Short and harmless. L repeats Component layout. E and F remain thin.
7. The Risks table duplicates the NFR Rollout bullet (SMTP, `pg_dump`, rollback appear three times). Missing risk: compromise of the admin account or the SQL editor.
8. `profiles.role` and `organiser_status` still overlap. If Finding 1's admin branch goes, `role` is a candidate to drop, or state why both exist.
9. `/api/health` "returns 200 whether or not an event is found" could hide a database error. Return 200 only when the RPC call itself succeeds.
10. The typed-title confirmation is a third confirmation beyond "two confirmations and a reason". Keep or cut and say which. `cancelled_by` is null for privileged sessions.

## Noted as sound

Derived seat count with row lock and same-transaction notifications; three RLS writes with column-level grants; firm Non-Goals; "frozen" defined and applied consistently; a concrete Risks table.

---

# Stage 8 re-audit (after author edits)

## Verdict: PASS. No Blockers, no Majors, 7 Nits.

All four earlier Majors are fixed (privileged-session path removed; `reassign_event` simplified and granted to nobody; grants moved to the end of `0004` with named roles and default privileges; `events_with_seats` owner-rights with `SELECT` revoked from `anon`; the one-unread rule defined once). A search for `role`, `cancelled_by`, `privileged`, `user_role`, and admin-branch wording found no stale references.

## Nits

1. The Functions intro and Risks row 1 say every function reads `auth.uid()` and has a wrong-user test. `reassign_event` does neither; its safety is the missing grant. Say "all functions except `reassign_event`".
2. `reassign_event` is a function nobody can call through the API. A README `UPDATE` with an approved-target check would be cheaper. The author kept it deliberately and it is consistent, so no change is requested.
3. The fact that `reassign_event` is admin-only and ungranted is repeated about ten times. State it once in Functions.
4. Item 12's blanket revoke may remove the Auth Hook's `supabase_auth_admin` grant. Say the revoke leaves it, give `ALTER DEFAULT PRIVILEGES` a role and schema, and add a pgTAP check that the hook works after `0004`.
5. Locking is not stated for `cancel_event` and `notify_me`. A `notify_me` racing a freeing cancel can leave a request never notified. A `cancel_event` racing a registration can miss that student's notification. Add "Lock the event row" to both. Also back the one-unread rule with a partial unique index on `(user_id, event_id, type) WHERE read_at IS NULL`.
6. `notifications.event_title (snapshot)` duplicates the title inside `message`. Drop it or say what reads it.
7. Altitude (carried over): the 47-item file list and prose test-case lists remain. Cosmetic blank line between items 35 and 36.

The skill's re-audit allowance for Stage 8 is used.
