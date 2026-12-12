# Student Event Registration

Students browse events, register, and cancel. Admin-approved organisers manage their own events. Built with Supabase (Auth, Postgres, row-level security) and Next.js on Vercel. The full spec is `docs/designs/student-event-registration.md`.

Live: https://agentic-demo-bay.vercel.app

## Local setup

1. `npx supabase start` (needs Docker)
2. `cp .env.example .env.local`, then paste the anon key from `npx supabase status` into `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. `npm install`
4. `npm run dev`, then open `http://localhost:3000`

Sign in as a seed user (`student1@student.com` to `student3@student.com`, `organiser@student.com`, `revoked@student.com`). The code arrives in Mailpit at `http://localhost:54324`. `npx supabase db reset` re-applies migrations and the seed.

## Approve or revoke an organiser

In the Supabase dashboard, open Table Editor, `profiles`, and set `organiser_status` to `approved` or `revoked` for the user's row.

## Move a revoked organiser's event

Run in the SQL editor (it runs as `postgres`; no API role can run it):

```sql
select public.reassign_event(
  '<event uuid>'::uuid,
  '<new approved organiser uuid>'::uuid
);
```

## Email

Supabase's built-in sender allows 2 emails an hour. Production uses custom SMTP (Gmail with an app password), which raises the limit to 30 an hour. In the dashboard:

1. Authentication, SMTP Settings: enable custom SMTP and fill in every field. The password is the provider's (for Gmail, an app password), not the database password.
2. Authentication, Emails, Templates: paste `supabase/templates/confirmation.html` into "Confirm sign up" and `supabase/templates/magic_link.html` into "Magic link". Both must contain `{{ .Token }}`, or students get a link instead of a code.
3. Authentication, Sign In / Providers, Email: set Email OTP Length to `6`. The login form accepts 6 digits only.
4. Enable the "Before user created" Auth Hook with `public.hook_restrict_email_domain`. It allows `<name>@student.com` (no `+`) and the project owner's `mtaufiq456@gmail.com`.

## Production

1. `npx supabase link` then `npx supabase db push`. Merge the migration's PR first.
2. In Vercel set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, and `CRON_SECRET` (a random string; Vercel sends it as `Authorization: Bearer <CRON_SECRET>` to the cron path).
3. Authentication, URL Configuration: set Site URL to the production URL.
4. `vercel deploy --prod`, or push to `main` (the Vercel project is connected to the GitHub repo).

## Keep-alive

A daily Vercel cron calls `/api/health` so the free Supabase project does not pause. When students report errors, check the Vercel cron logs and the Supabase project status first.

## Backups

Free projects have no managed backups. Run `pg_dump` before each production migration and keep the file.

## Accepted lint warning

Supabase's linter warns about `events_with_seats` (a view that runs with its owner's rights). This is intended: the view must count every student's registrations, which row-level security hides from a student. `is_registered` and `is_requested` use `auth.uid()`, so they describe the caller only, and `anon` has no `SELECT` on the view.

## Commands

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm test` | Unit tests |
| `npm run db:test` | pgTAP tests (stack running) |
| `npm run db:types` | Regenerate `src/lib/database.types.ts` |
| `npm run test:integration` | Concurrency test (stack running) |
