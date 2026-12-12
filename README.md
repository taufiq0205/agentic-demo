# Student Event Registration

Students browse events, register, and cancel. Admin-approved organisers manage their own events. Built with Supabase (Auth, Postgres, row-level security) and Next.js on Vercel. The full spec is `docs/designs/student-event-registration.md`.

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

Supabase's built-in sender has a low hourly limit. Before launch, in the dashboard:

1. Configure a custom SMTP provider (still to be chosen), then raise the `email_sent` rate limit. It is a hosted setting that applies only with custom SMTP.
2. Paste `supabase/templates/confirmation.html` and `supabase/templates/magic_link.html` into the "Confirm signup" and "Magic Link" templates. Both must contain `{{ .Token }}`.
3. Enable the "Before user created" Auth Hook with `public.hook_restrict_email_domain`.

## Production

1. `npx supabase link` then `npx supabase db push`
2. In Vercel set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, and `CRON_SECRET` (a random string; Vercel sends it as `Authorization: Bearer <CRON_SECRET>` to the cron path).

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
