# AGENTS.md

Instructions for AI agents working in this repository. Read this file first, then the design document.

## Source of truth

The full spec and implementation plan are in
`docs/designs/student-event-registration.md`. Read the whole document before writing code.
If this file and the design document disagree, the design document wins. Report the
disagreement instead of picking silently.

Do not use `design_draft.md`. It is an older draft kept only for history.

## Project overview

A web app where about 100 students browse events, register, and cancel. Admin-approved
organisers create and manage their own events and see who registered.

*   **Students:** sign in with a verified `student.com` email (one-time code). They browse
    events, register, cancel until the event starts, and press "Notify me" on full events.
    Event cards show remaining seats and a "registered" badge.
*   **Organisers:** create, update, and cancel only their own events. They set date, time,
    and capacity, view participants, and export a CSV. Cancelling needs two confirmations
    and a reason. Registered students get a bell notification.
*   **Admin:** the Supabase project owner. Approves or revokes organisers in the dashboard.
    No admin screen in the app.
*   **Success measure:** every event shows an accurate remaining-seat count, including when
    two students register for the last seat at the same moment.

### Stack

Supabase (Auth, Postgres, row-level security) and Next.js 16 (App Router) on Vercel.
TypeScript, Tailwind CSS 4, Vitest, pgTAP. Node 22 LTS, npm.

### Rules that must not be broken

*   Seat and notification writes go through Postgres functions. The browser never inserts
    or updates `registrations`, and never updates `events`.
*   Remaining seats are derived from registrations. Never store a seat counter.
*   Every user-facing function checks ownership with `auth.uid()`, never a value from the client.
*   `reassign_event` is granted to no API role. The admin runs it in the SQL editor.
*   Never send the Supabase service-role key to the browser.
*   Timezone is `Asia/Kuala_Lumpur`. Store times in UTC.
*   Notifications use the bell icon only. No email notifications.
*   Out of scope: waitlist, view tracking, admin screen, payments, QR check-in.

## Phases

Work one phase at a time. Each phase has an exit command in the design document under
"Detailed Implementation Plan". A phase is done only when its exit command passes.

| Phase | Scope | Status | Exit command |
| :--- | :--- | :--- | :--- |
| A | Project scaffold | **Active** | `npm run lint && npm run typecheck && npm run build` |
| B | Database: migrations, seed, pgTAP tests | Pending | `npx supabase start && npm run db:test` |
| C | Shared code: types, proxy, time, CSV, errors | Pending | `npm run db:types`, then `npm run typecheck && npm test` |
| D | Pages and components | Pending | `npm run build`, plus the manual checklist in the design document |
| E | Integration test (last-seat concurrency) | Pending | `npm run test:integration`, 20 runs in a row |

Rules:

*   Do not start a phase until the one before it is merged to `main`.
*   Do not do work from a later phase early, even if it looks small.
*   When a phase is merged, change its status here in the same PR: Done for that phase,
    Active for the next one.
*   If the exit command cannot pass because of a mistake in the design document, stop and
    report it. Do not work around it.

### Open items

*   **SMTP provider** for sign-in codes is not chosen. It does not block Phases A to D. It
    blocks launch.
*   Check these in Phases A and B, because no reviewer verified them: how `supabase test db`
    orders files, pgTAP access after a role switch, whether the Auth Hook runs for
    admin-created users, and the exact files `create-next-app` generates.

## Git workflow

Default branch: `main`. It is protected by convention: never commit or push to it directly.

### Branches

*   Create one new branch per phase, from an up-to-date `main`.
*   Name: `phase-a-scaffold`, `phase-b-database`, `phase-c-shared-code`,
    `phase-d-pages`, `phase-e-integration`.
*   For fixes outside a phase, use `fix/<short-description>`. For docs, use
    `docs/<short-description>`.
*   Start a phase:
    ```
    git checkout main
    git pull origin main
    git checkout -b phase-a-scaffold
    ```

### Commits

*   Small commits, one logical change each. Commit often inside a phase.
*   Message format: `<type>: <summary>` in the imperative, under 72 characters.
    Types: `feat`, `fix`, `test`, `docs`, `chore`, `refactor`.
    Example: `feat: add register_for_event function`
*   Add a body when the reason is not obvious.
*   Never commit secrets, `.env.local`, or real keys. Only `.env.example` is committed.
*   Never commit generated build output (`.next`, `node_modules`). `.gitignore` covers them.
*   Commit `package-lock.json` and `src/lib/database.types.ts`. Both are meant to be tracked.

### Pull requests

*   Merge into `main` only through a pull request. One PR per phase.
*   Before opening the PR, run the phase's exit command and confirm it passes.
*   Push the branch and open the PR:
    ```
    git push -u origin phase-a-scaffold
    ```
*   PR title: `Phase A: project scaffold` (same pattern for each phase).
*   PR description must include:
    1.  What the phase delivers, as a short list.
    2.  The exit command and its result.
    3.  Anything that differs from the design document, and why.
    4.  The update to the Phases table in this file.
*   Keep the PR to the phase's scope. Put unrelated changes in a separate PR.
*   Do not merge your own PR without the user's approval.
*   After the merge: `git checkout main && git pull origin main`, then delete the branch.

### Never do without the user's explicit request

*   Force push (`git push --force`), or rewrite history on a pushed branch.
*   `git reset --hard`, `git clean -fd`, or deleting branches that are not yours.
*   Push to `main`.
*   Change the remote, or edit `.gitignore` to ignore files that are already tracked.

## Working rules for agents

*   Follow the numbered items in the design document in order. Item numbers are stable.
*   Match the design document's names, signatures, error codes, and message text exactly.
    The Function contract and the notification text are fixed.
*   Write the tests that the design document lists for the phase. A phase without its tests
    is not done.
*   When something in the design document is unclear or seems wrong, ask the user. Do not
    guess on schema, grants, or error codes.
*   Do not add features, libraries, or files that the design document does not list.
*   Prefer the smallest change that satisfies the plan.
*   After each phase, report: what was done, the exit command output, and anything skipped
    or unverified.

## Commands

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `next typegen && tsc --noEmit` |
| `npm test` | Unit tests (no services needed) |
| `npm run test:integration` | Integration test (needs `npx supabase start`) |
| `npm run db:test` | pgTAP database tests (needs `npx supabase start`) |
| `npm run db:types` | Regenerate `src/lib/database.types.ts` (needs `npx supabase start`) |
| `npx supabase start` / `stop` | Start and stop the local Supabase stack |

Local sign-in codes arrive in Mailpit at `http://localhost:54324`.

Several of these scripts do not exist until Phase A creates `package.json`.

## Repository layout

```
AGENTS.md                      this file
docs/designs/                  design document (source of truth)
concepts_brief.md              original ideation notes (background only)
*_report.md                    design review history (background only)
supabase/                      migrations, seed, templates, pgTAP tests (Phase B)
src/                           Next.js app, shared code, components (Phases C and D)
tests/                         integration tests (Phase E)
```
