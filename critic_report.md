# Stage 7: Critic Review

Target: `docs/designs/student-event-registration.md`, FeatureRange lines 1 to 260.
Reviewers: `egm-design` and `egm-structural` (standard: feature-spec-standard), `egm-style`.

## Design critic

### Major

1. **Alternatives attributed to "the author" with no link (Alternatives A to H).** The standard needs concrete trade-offs and no unlinked attribution. A to D have real reasons. E, F, and G are thin ("more to build", "for now"). Decisions that shaped the design have no alternative entry: polling vs Supabase Realtime, reusing the registration row vs a new row, email one-time code vs other sign-in, functions plus RLS vs functions only. Fix: drop "Rejected by author", state the reason, add the missing entries.
2. **Admin actions cannot run as written (`reassign_event`, admin path of `cancel_event`).** Every function reads `auth.uid()` and these two require `role = admin`. The Supabase SQL editor runs as the `postgres` role with no user token, so `auth.uid()` is NULL and the admin check fails. The recovery path in CUJ 7 cannot run. Fix: add a minimal admin-only route, or an explicit privileged-caller branch in these two functions, or another stated mechanism.
3. **A revoked organiser can still read participant emails.** `get_participants` checks ownership only. A revoked organiser keeps ownership of frozen events and can still export student emails. Fix: require `approved` in `get_participants` (decide intent and test it).
4. **Function state guards are incomplete.** `update_event` does not reject cancelled or started events and does not say whether `starts_at` must be in the future when only the title changes. `cancel_event` does not reject an already cancelled event (second call overwrites the reason and re-notifies). `cancel_registration` does not say what happens with no registration or on a cancelled event. Fix: list guards per function (event status, started, caller state, no-op behaviour).
5. **Direct event INSERT under RLS is under-constrained.** A client can still set `cancelled_reason`, `cancelled_by`, `cancelled_at`, `created_at`, `updated_at` and unbounded `title`, `description`, `location`. Fix: restrict INSERT to listed columns, add length checks, or use a `create_event` function.
6. **Missing profile creation and multi-account details.** The doc does not say how a `profiles` row is created on first sign-in (a trigger after insert on `auth.users` is the usual way, which the doc's "avoid editing auth schema" line could be read to forbid). Plus-addressing (`a+1@student.com`) lets one person hold several accounts and seats. Fix: specify profile creation and decide on plus-address handling.
7. **Unverified Supabase claims.** No documentation reference for the Auth Hook or its readable-error behaviour. A free project has no managed backups, yet the plan says to take a backup before each migration. The weekly ping has no named mechanism or owner and little margin against a roughly 7-day pause. The SMTP free-tier quota is not stated. Fix: cite docs, name the keep-alive mechanism, describe a manual backup procedure.
8. **Anonymous endpoint under-specified.** Postgres grants EXECUTE to PUBLIC by default. The doc does not say to revoke it and grant selectively, so other functions may be callable by `anon`. The ID type is not stated (sequential IDs make share links enumerable). Fix: state grants per function, use UUIDs, add an abuse note.

### Nit

9. Dangling references: "four assumptions stated in the Technical Plan", the weekly ping missing from decisions, and "the one success measure" with no success-measure section.
10. The goal says the notification "says what changed", but the collapse rule overwrites the message with the latest edit. Define the message as the latest details and match the goal.
11. Re-registration keeps the original `created_at`, so the participant list could show a stale registration time.
12. The countdown goal wording is ambiguous. The CSV formula prefix list omits tab and carriage return.
13. No retention rule for `notifications` (negligible at this size, say so).

Verified: seat race handling (CUJ 2), Alternatives A to D, no service-role key in the browser.

## Structural critic

### Major

1. **`### Future Improvements` is an H3 under Non-Functional Requirements.** It is a top-level section. Make it `## Future Improvements`.
2. **Risks are scattered.** The standard expects "Risks and Mitigations". Risks sit in `### Risks to watch` (inside the Technical Plan) and in Non-Functional Requirements, and one bullet states no failure mode. Consolidate under one heading.
3. **"Decisions Taken During Drafting" is out of order and refers forward.** It sits before CUJs and the Technical Plan and says the assumptions were "stated in the Technical Plan", which has no such list. Move it after the Technical Plan or merge it into Open Questions.
4. **The Technical Plan has loose content before its first H3.** The diagram and intro prose have no heading. Add `### Component layout`.

### Nit

5. Horizontal rules are used inconsistently. 6. "Rejected by author" without a link (same as design finding 1). 7. `### Functions (...)` heading carries a qualifier; shorten it. 8. `### Event states` is a run-on paragraph; make it a list. 9. No action on the metadata block.

## Style critic

### Major

1. "The interface is modern and responsive" is untestable. Replace with a testable layout criterion (one column on phones, card grid on larger screens).
2. "Cannot go wrong" in The Problem is vague. Say the seat count stays accurate when two students register at the same moment.
3. "a countdown to the start, set by the organiser" is ambiguous. Make "set by the organiser" modify the start date and time.
4. "Decisions Taken During Drafting" is process narrative ("approved by the author without changes") and uses "frozen" before CUJ 7 defines it. State decisions as facts and define "frozen" at first use.
5. The weekly keep-alive is stated as a design fact but appears nowhere else in the design. Name the scheduler and the checker, or move it to Rollout. Drop "decided by the author".
6. "Rejected by author:" repeats eight times. Keep only the reasons. Replace "for now" in Alternative G with the condition for revisiting.
7. "a few messages per hour" has no source. Give the number and source, or point to the Supabase docs. Phrase the readable error as a requirement ("must return").

### Nit

8. Cut "simple" in "three simple single-row writes". 9. Replace "many events running" with a number. Rephrase "No caching or queues are needed" as "not planned at about 100 users". 10. Use one term for seat count (seats left, remaining seats, seat count) and one for bell notification. 11. Drop redundant parentheticals in the `reassign_event` bullet. 13. Use "will get" in the wrong-user test sentence. 14. Name the Vercel rollback feature and the owner of the pre-migration backup. 15. Give measurable triggers for "too slow" and "becomes a chore".
