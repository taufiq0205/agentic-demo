# Stage 5: Initial Zoom Out Review

Target: `docs/designs/student-event-registration.md`
Reviewers: `egm-zoom-out` (standard: zoom-out-standard), `egm-inventive-catalyst` (Mode: REVIEW)

## Zoom Out verdict: PASS with changes

Context check: passes. Reuse check: not run; the workspace has no code.

### Findings

1. **Major. Technical Plan diagram vs. Implementation Plan items 24 to 26.** The diagram and the "all writes go through Postgres functions" text show the browser calling Supabase directly. The Implementation Plan adds server actions (`registrations.ts`, `events.ts`, `notifications.ts`) that wrap each function call. That puts two layers on one data path with no stated reason, and Alternative F rejects server actions as the main architecture. Pick one path: call `supabase.rpc` from components, or use server actions and redraw the diagram. Smallest option: keep server actions only where they do real work (Kuala Lumpur to UTC conversion, page revalidation).
2. **Major. Technical Plan "Functions" vs. Implementation Plan items 11 and 24.** Clients cannot write `notify_requests` (read-only RLS), yet no function creates or removes a row. Item 24 has `notifyMe` and `removeNotifyMe` that need one. `get_public_event` appears in item 11 and the RLS section but not in the Functions list. The "Notify me" goal cannot be built as written. Add `notify_me`, `remove_notify_me`, and `get_public_event` to the Functions list.
3. **Major. Goals, `notifications.type`, `update_event`, item 15.** `event_changed` notifications (title, time, or location change) appear in no Goal, CUJ, or Non-Goal. They add an enum value, a diff check in `update_event`, a fan-out, and a test case. Add a goal and a CUJ, or cut it. Cutting is cheaper.
4. **Nit. Items 21 to 23 and 38 to 45.** Helper function names and every component file are listed. Reduce to module-level responsibilities. Keep architectural interfaces such as the error-code list.
5. **Nit. `Countdown.tsx` (item 42) and `/events/[id]`.** A live countdown is in no Goal or CUJ. Drop it or add it as a goal.
6. **Nit. `CancelEventDialog` (item 44).** Typing the event title is a third confirmation nobody requested. Keep it only if the author wants it.
7. **Nit. Data model.** `role` and `organiser_status` overlap, and `role = admin` is never used by the app. `events.cancelled_by` always equals the owner. State why both columns exist or remove them.
8. **Nit. Sign-in section and item 9.** A trigger on `auth.users` that rejects an insert returns an opaque error. Supabase's "before user created" Auth Hook is the standard way to restrict signup domains. Check it fits the one-time-code flow. Item 29's clear message is harder with the trigger.
9. **Nit. Open Questions.** The section says "None" and then lists four assumptions. Rename it or move them under a "Decisions" heading.

### Noted as sound

* Seat count is derived, and the event row lock plus same-transaction notifications remove the race the design depends on.
* Non-Goals are firm (no email, waitlist, admin UI, view tracking).
* No caching, queues, or realtime; polling every 60 seconds fits the scale.
* Alternatives record the trade-offs for each rejected option.

## Inventive Catalyst verdict

No false compromise detected.

* Unexamined compromises: the main trade-offs are stated and justified (derived seat count, row lock with same-transaction notifications, polling, bell as the only channel).
* Coupling: putting seat, ownership, and duplicate rules in Postgres functions is a deliberate choice with one enforcement point.
* Failure handling: late requests are rejected by the server, wrong-user calls return "not found", errors map to codes, concurrency is tested, and the paused free-tier database has a mitigation.
* Not flagged (stated, bounded choices): several notified students can compete for one freed seat (Alternative D accepts this); notification fan-out inside the locked transaction only matters at much larger scale.

---

# Stage 5 re-audit (after author edits)

Edits applied before this re-audit: Option A (components call `supabase.rpc`, server actions removed), `notify_me`, `remove_notify_me`, `get_public_event` added to Functions, `event_changed` kept with CUJ 6 and a collapse rule, Open Questions split from decisions. The three original Majors are closed.

## Zoom Out verdict: pass, no Blockers

### Findings

1. **Major. Detailed Implementation Plan, items 8, 11, 13 to 16, 21 to 23, 38 to 41. Altitude drop.** The plan names helper functions, index definitions, error codes, and UI step details. Reduce to components and boundaries. The concurrency approach (row lock, one transaction) stays.
2. **Major. Technical Plan, Functions and Access rules. Everything is a security-definer function.** `mark_read`, `remove_notify_me`, and `create_event` are single-row writes that plain RLS policies can enforce. Each extra security-definer function adds a bypass-RLS surface and a wrong-user test. Keep functions for the four seat-affecting writes, or state that uniformity is a deliberate trade-off.
3. **Major. Sign-in and profiles. Missing dependency and non-standard hook.** Supabase's built-in email sender is heavily rate-limited, so about 100 students signing in likely needs a custom SMTP provider. The doc lists no sender. Rejecting domains with a trigger edits Supabase's managed `auth` schema; the "before user created" auth hook is the supported mechanism.
4. **Nit.** `pending` is never set by any code path (no approval screen), so the pending UI and pending tests are speculative. `cancelled_by` is redundant.
5. **Nit.** The countdown has no goal behind it.
6. **Nit.** CUJ 7 ("reassigns the events") names no procedure for reassignment. Name it in the README item or drop "reassigns".
7. **Nit.** Keep-alive: choose the weekly ping or the paid plan and record it.

## Inventive Catalyst findings

1. **Major. Revoked organiser has no exit.** Freezing is a side effect of the `approved` check. No function exists to reassign events or let an admin cancel one. Proposed: allow `cancel_event` for owner-and-approved or admin, and add an admin-only `reassign_event(event_id, new_organiser_id)` that uses the same locking and notification rules. Costs: one more security-definer function, a wider blast radius if the admin account is compromised, and a larger test matrix.
2. **Nit. "Forward-only migrations" and "Vercel rollback" do not compose.** Rolling the front end back after a schema change can call functions that changed. Proposed: expand/contract migrations. Likely more than a 100-user app needs.
3. **Nit. "Notify me" does not match a waitlist's outcome.** One freed seat notifies every opted-in student, and only the first to register gets it. Others lose their request silently. Proposed: delete the `notify_requests` row only when that student registers, and collapse unread `seat_available` notifications. Cost: students keep getting notices until they remove the request.
