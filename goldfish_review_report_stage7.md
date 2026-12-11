# Goldfish Annotated Review Report

**Target:** `docs/designs/student-event-registration.md` (lines 1-260, FeatureRange)
**Sources:** `critic_report.md` (design, structural, style reviewers). Duplicates across reviewers are merged.
**Status:** resolved (auto accept; Issue 1 partly answered: free plan, SMTP provider still open)

Legend: PROPOSE FIX = valid, fix proposed. ESCALATE = needs a fact only the author has. DECLINE = Nit, recorded, not fixed. No findings are contested: every one points at something a human reader of the document would also hit.

## Escalated (need the author's knowledge)

### [Issue 1] [`egm-design`] - Severity: Major
*   **Affected Scope:** Sign-in, Risks to watch, Rollout (SMTP provider, plan tier, backups)
*   **Discrepancy Description:** The doc assumes free-tier Supabase and a custom SMTP sender, but names neither the provider nor the plan. Free projects have no managed backups, and the SMTP free quota is not stated.
*   **Rationale:** Which provider and plan you use is not in any file a reviewer could read.
*   ***AI Suggestion:*** ESCALATE
*   ***Justification:*** The evidence is your account setup, outside the document. Tell me: (a) Supabase free or paid? (b) SMTP provider (for example Resend, Brevo, school mail server)? Until then I will word the doc as "free tier assumed" and add a manual `pg_dump` backup step.
*   ***Proposed Edit:*** Location: Sign-in, Rollout. Change: name the provider and plan once you answer. If you do not know yet, add them to Open Questions.

## Proposed fixes (Major)

### [Issue 2] [`egm-design`] - Severity: Major
*   **Affected Scope:** Functions: `reassign_event`, `cancel_event` (admin path); CUJ 7
*   **Discrepancy Description:** Admin functions check `role = admin` from `auth.uid()`. The Supabase SQL editor runs as the `postgres` role with no user token, so `auth.uid()` is NULL and the check fails. The revoked-organiser recovery path cannot run.
*   **Rationale:** I introduced this when adding `reassign_event`. The reviewer is right.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Smallest change that keeps "no admin screen": these two functions also allow a privileged database session (the `postgres` or `service_role` session), and still allow a signed-in user whose profile has `role = admin`. The admin runs them in the SQL editor. This is an architecture choice, so confirm it.
*   ***Proposed Edit:*** Location: `reassign_event` and `cancel_event` bullets. Change: "Caller must be a signed-in user with `role = admin`, or a privileged database session (the `postgres` or `service_role` role, such as the Supabase SQL editor). Any other caller gets 'not found'."

### [Issue 3] [`egm-design`] - Severity: Major
*   **Affected Scope:** `get_participants`
*   **Discrepancy Description:** A revoked organiser still owns frozen events and can export student emails.
*   **Rationale:** Contradicts the privacy line and the meaning of "revoked".
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Revocation should remove access to student data. The admin keeps access through the privileged session.
*   ***Proposed Edit:*** Location: `get_participants`. Change: "Caller must own the event and be `approved`, or be an admin or privileged session. Otherwise 'not found'. A revoked organiser cannot view or export participants."

### [Issue 4] [`egm-design`] - Severity: Major
*   **Affected Scope:** Functions: `update_event`, `cancel_event`, `cancel_registration`, `register_for_event`
*   **Discrepancy Description:** Missing guards: `update_event` accepts cancelled and started events and does not say when `starts_at` must be in the future. `cancel_event` can run twice (overwrites the reason, re-notifies everyone). `cancel_registration` is undefined with no registration or on a cancelled event.
*   **Rationale:** Each is a reachable state with no stated outcome.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Add one guard line per function.
*   ***Proposed Edit:*** Location: Functions. Change: `update_event`: reject cancelled or started events; require a future `starts_at` only when `starts_at` changes. `cancel_event`: reject an event that is already cancelled (no overwrite, no new notifications) and an event that has started. `cancel_registration`: if the student has no `registered` row, change nothing and return the current state; allowed on a cancelled event as a no-op. `register_for_event` already rejects cancelled and started events.

### [Issue 5] [`egm-design`] - Severity: Major
*   **Affected Scope:** Access rules, `events` insert policy
*   **Discrepancy Description:** The insert policy lets a client set `cancelled_reason`, `cancelled_by`, `cancelled_at`, timestamps, and unbounded text.
*   **Rationale:** A client could create an "active" event with cancellation fields set.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Column-level insert grant plus length checks keeps the plain-RLS decision.
*   ***Proposed Edit:*** Location: `events` access rule. Change: "Insert is granted only on `organiser_id`, `title`, `description`, `location`, `starts_at`, and `capacity`; all other columns take their defaults. Table checks limit `title` to 120, `location` to 200, and `description` to 2000 characters."

### [Issue 6] [`egm-design`] - Severity: Major
*   **Affected Scope:** Sign-in, `profiles`
*   **Discrepancy Description:** The Technical Plan does not say how a `profiles` row is created. Plus-addressing (`a+1@student.com`) lets one person hold several accounts and several seats.
*   **Rationale:** Profile creation is in implementation item 8 only. A reader of the plan cannot find it. Every RLS and function check reads `profiles`.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Creating a profile with an after-insert trigger on `auth.users` is the supported Supabase pattern and does not conflict with the hook. For plus-addresses, the hook rejects a `+` in the local part. If the school issues addresses with `+`, say so and I will drop this.
*   ***Proposed Edit:*** Location: Sign-in. Change: add "After a user is created, a trigger inserts a `profiles` row with `role = student` and `organiser_status = none`. The hook also rejects any address with a `+` in the part before `@`, so one person cannot hold several accounts."

### [Issue 7] [`egm-design`, `egm-style`] - Severity: Major
*   **Affected Scope:** Risks, Rollout, Sign-in (keep-alive, backups, Supabase claims)
*   **Discrepancy Description:** The weekly ping has no named mechanism and little margin against a roughly seven-day pause. "Take a Supabase backup" assumes managed backups that free projects lack. "A few messages per hour" has no source, and the readable-error behaviour of the hook is asserted, not required.
*   **Rationale:** Operational claims without a mechanism or source.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Name the mechanism and phrase uncertain behaviour as a requirement.
*   ***Proposed Edit:*** Location: Risks, Rollout, Sign-in. Change: keep-alive becomes "a daily Vercel Cron call to `/api/health` (checked in the Vercel dashboard when students report errors)". Backup becomes "run `pg_dump` against the project before each production migration and keep the file". SMTP limit becomes "the built-in sender has a low hourly limit (see Supabase documentation)". The hook "must return an error message the login page can show".

### [Issue 8] [`egm-design`] - Severity: Major
*   **Affected Scope:** `get_public_event`, function permissions
*   **Discrepancy Description:** Postgres grants EXECUTE on functions to everyone by default, so other functions may be callable by `anon`. The event ID type is not stated, so sequential IDs would make share links guessable.
*   **Rationale:** Security default that the doc must override.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** State grants explicitly and use random IDs.
*   ***Proposed Edit:*** Location: Functions, Data model, Risks. Change: "EXECUTE is revoked from PUBLIC on every function. Only `get_public_event` is granted to `anon`. The other functions are granted to `authenticated` only. Event IDs are UUIDs."

### [Issue 9] [`egm-design`, `egm-structural`, `egm-style`] - Severity: Major
*   **Affected Scope:** Alternatives Considered A to H
*   **Discrepancy Description:** "Rejected by author" repeats eight times, with no link. E, F, and G give thin reasons. Decisions that shaped the design have no entry: polling vs Supabase Realtime, reusing the registration row vs a new row, email one-time code vs other sign-in, functions plus RLS vs functions only.
*   **Rationale:** The standard asks for concrete trade-offs and no unlinked attribution.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Remove the attribution, keep the technical reason, and add four entries.
*   ***Proposed Edit:*** Location: Alternatives. Change: replace "Rejected by author:" with "Reason for rejection:". Rewrite G's "for now" as "Revisit if students report missing notifications". Add Alternatives I (Supabase Realtime for the bell: needs socket handling and adds little at 100 users), J (new row per re-registration: breaks the unique constraint), K (password or magic-link sign-in: one-time code was chosen for a simple flow without passwords), and L (all writes as functions: more security-definer functions and tests).

### [Issue 10] [`egm-structural`, `egm-style`] - Severity: Major
*   **Affected Scope:** `## Decisions Taken During Drafting`, `## Open Questions`
*   **Discrepancy Description:** The section sits before the CUJs and Technical Plan, says the assumptions were "stated in the Technical Plan" (which has no such list), is process narrative, and uses "frozen" before it is defined.
*   **Rationale:** Dangling reference and forward reference.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Move it after the Technical Plan as "Design Decisions", state them as facts, and define "frozen" at first use.
*   ***Proposed Edit:*** Location: lines 45-56. Change: delete `## Decisions Taken During Drafting` here. After `### Event states` add `## Design Decisions` listing the four decisions as facts, plus "Frozen event: an event whose organiser is not `approved`. The organiser cannot edit or cancel it. The admin can." Keep `## Open Questions` with the answers to Issue 1.

### [Issue 11] [`egm-structural`] - Severity: Major
*   **Affected Scope:** `### Future Improvements` (H3 under Non-Functional Requirements)
*   **Discrepancy Description:** It is a top-level section at the wrong heading level.
*   **Rationale:** Heading hierarchy.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Mechanical.
*   ***Proposed Edit:*** Location: line 252. Change: `### Future Improvements` to `## Future Improvements`.

### [Issue 12] [`egm-structural`] - Severity: Major
*   **Affected Scope:** `### Risks to watch`, Non-Functional Requirements
*   **Discrepancy Description:** Risks are split between two places, one bullet gives no failure mode, and no section is named "Risks and Mitigations".
*   **Rationale:** Required by the feature-spec standard.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** One section with risk, failure mode, and mitigation.
*   ***Proposed Edit:*** Location: after Technical Plan. Change: add `## Risks and Mitigations` with rows: missing ownership check (leak of participants, wrong-user tests), paused database (students see errors, daily keep-alive), security-definer misuse (RLS bypass, pinned search path and revoked PUBLIC execute), SMTP quota (sign-in codes fail, custom provider), losing a seat race (clear error shown). Remove `### Risks to watch` from the Technical Plan.

### [Issue 13] [`egm-structural`] - Severity: Major
*   **Affected Scope:** `## Technical Plan (Architecture)`, content before the first H3
*   **Discrepancy Description:** The introduction and diagram have no heading.
*   **Rationale:** Heading structure.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Mechanical.
*   ***Proposed Edit:*** Location: after the Stack line. Change: add `### Component layout` above the intro prose and diagram.

### [Issue 14] [`egm-style`] - Severity: Major
*   **Affected Scope:** Goals ("modern and responsive"), The Problem ("cannot go wrong"), Goals (countdown wording)
*   **Discrepancy Description:** "Modern" is untestable, "cannot go wrong" is vague, and "a countdown... set by the organiser" reads as if the organiser sets the countdown.
*   **Rationale:** Imprecise wording.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Replace with checkable statements.
*   ***Proposed Edit:*** Location: Goals, The Problem. Change: "The interface uses one column on phones and a card grid on larger screens." "One seat count per event that stays accurate when two students register at the same moment." "Each event shows the start date and time the organiser set, and a countdown to that start."

### [Issue 15] [`egm-design`, `egm-style`] - Severity: Major
*   **Affected Scope:** Goals (notification content), `notifications`, `update_event`
*   **Discrepancy Description:** The goal says the notification "says what changed", but the collapse rule overwrites the message with the latest edit, so an earlier change disappears.
*   **Rationale:** Goal and mechanism disagree.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Make the notification show the event's current details, which is what a student needs.
*   ***Proposed Edit:*** Location: Goals, `update_event`, CUJ 6. Change: "get a bell notification that shows the event's current title, start time, and location". The collapse rule keeps one unread notification per event with those latest values.

## Proposed fixes (Nit worth doing)

### [Issue 16] [`egm-design`] - Severity: Nit
*   **Affected Scope:** `registrations.created_at`, `get_participants`
*   **Discrepancy Description:** Re-registering flips the old row back, so the participant list shows the original registration time.
*   **Rationale:** Stale data in the list organisers rely on.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** One column.
*   ***Proposed Edit:*** Location: `registrations` row. Change: add `registered_at`, set on each register; `get_participants` returns it.

### [Issue 17] [`egm-style`, `egm-structural`] - Severity: Nit
*   **Affected Scope:** Functions heading, `### Event states`, vocabulary, redundant parentheticals
*   **Discrepancy Description:** `### Functions (security definer; ...)` carries a qualifier, Event states is a run-on paragraph, "seat count / remaining seats / seats left" and "bell / bell notification / notification" are mixed, and `reassign_event` has two redundant phrases.
*   **Rationale:** Consistency.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** Cheap and mechanical.
*   ***Proposed Edit:*** Change: heading to `### Functions` with the qualifier in the first line, Event states as a list, use "remaining seats" and "bell notification" throughout, delete "(organiser change is a visible change)" and "so there is still no admin screen" in the `reassign_event` bullet.

### [Issue 18] [`egm-design`] - Severity: Nit
*   **Affected Scope:** CSV prefix rule, "many events", "No caching or queues are needed"
*   **Discrepancy Description:** The CSV formula prefix omits tab and carriage return starters. "Many events" has no number. "Not needed" claims a verified need.
*   **Rationale:** Precision.
*   ***AI Suggestion:*** PROPOSE FIX
*   ***Justification:*** One-line edits.
*   ***Proposed Edit:*** Change: prefix cells starting with `=`, `+`, `-`, `@`, tab, or carriage return. "With many events running" becomes "With several events running each week". "No caching or queues are planned at about 100 users."

## Declined (Nits, recorded)

*   **[Issue 19] `egm-design` 13:** no retention or pruning for `notifications`. DECLINE: negligible at about 100 users. Recorded.
*   **[Issue 20] `egm-structural` 5, 9:** inconsistent horizontal rules, metadata block without `Reviewers` or `Last updated`. DECLINE.
*   **[Issue 21] `egm-style` 13, 15:** "will get" tense in the wrong-user test sentence, and measurable triggers for "too slow" and "becomes a chore". DECLINE: wording only.
