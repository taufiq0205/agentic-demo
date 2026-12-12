import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";
import { availability, toEventRow } from "@/lib/events";
import { formatKl } from "@/lib/time";
import Icon from "@/components/Icon";
import { DateTile, SeatMeter, StateBadge } from "@/components/EventCard";

function PageHeader({ action }: { action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Your events</h1>
        <p className="text-sm text-muted">Create events, edit them, and see who registered.</p>
      </div>
      {action}
    </div>
  );
}

async function OrganiserEvents() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("organiser_status")
    .eq("id", user.id)
    .maybeSingle();
  const revoked = profile?.organiser_status !== "approved";

  const { data, error } = await supabase
    .from("events_with_seats")
    .select("*")
    .eq("organiser_id", user.id)
    .order("starts_at", { ascending: false });
  if (error) throw error;
  const events = data.map(toEventRow);

  return (
    <>
      <PageHeader
        action={
          !revoked && (
            <Link href="/organiser/events/new" className="btn btn-primary">
              <Icon name="plus" />
              New event
            </Link>
          )
        }
      />
      {revoked && (
        <p role="status" className="alert alert-warning mb-6">
          <Icon name="alert" className="mt-0.5 size-4" />
          Your organiser access is not active
        </p>
      )}
      {events.length === 0 ? (
        <div className="card p-8 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-subtle">
            <Icon name="calendar" className="size-5 text-muted" />
          </div>
          <p className="mt-4 text-sm text-muted">No events yet.</p>
          {!revoked && (
            <Link href="/organiser/events/new" className="btn btn-secondary mt-4">
              <Icon name="plus" />
              Create your first event
            </Link>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {events.map((e) => {
            const state = availability(e);
            return (
              <li key={e.id} className="card flex flex-wrap gap-4 p-4">
                <DateTile iso={e.starts_at} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h2 className="leading-snug font-semibold wrap-break-word">{e.title}</h2>
                    <StateBadge state={state} />
                  </div>
                  <p className="flex items-center gap-1.5 text-sm text-muted">
                    <Icon name="clock" />
                    <time dateTime={e.starts_at}>{formatKl(e.starts_at)}</time>
                  </p>
                  {state !== "cancelled" && (
                    <div className="max-w-xs pt-2">
                      <SeatMeter registered={e.registered_count} capacity={e.capacity} />
                    </div>
                  )}
                </div>
                {!revoked && (
                  <Link
                    href={`/organiser/events/${e.id}`}
                    className="btn btn-secondary btn-sm w-full sm:w-auto sm:self-center"
                  >
                    Manage
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3">
      <span className="sr-only">Loading…</span>
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="card flex flex-wrap gap-4 p-4">
          <div className="skeleton h-13 w-12 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="skeleton h-4 w-1/2 max-w-xs" />
            <div className="skeleton h-3.5 w-1/3 max-w-40" />
            <div className="skeleton h-1.5 max-w-xs rounded-full" />
          </div>
          <div className="skeleton h-9 w-full rounded-lg sm:h-8 sm:w-20 sm:self-center" />
        </div>
      ))}
    </div>
  );
}

export default function OrganiserPage() {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader action={<div className="skeleton h-11 rounded-lg sm:h-10 sm:w-32" />} />
          <ListSkeleton />
        </>
      }
    >
      <OrganiserEvents />
    </Suspense>
  );
}
