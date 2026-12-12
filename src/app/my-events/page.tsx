import { Suspense } from "react";
import Link from "next/link";
import { createServerClient } from "@/lib/supabase/server";
import { toEventRow } from "@/lib/events";
import { hasStarted } from "@/lib/time";
import EventCard from "@/components/EventCard";
import { EventGridSkeleton } from "@/components/EventList";
import Icon from "@/components/Icon";

async function MyEvents() {
  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from("events_with_seats")
    .select("*")
    .eq("is_registered", true);
  if (error) throw error;

  const rows = data.map(toEventRow);
  const upcoming = rows
    .filter((e) => !hasStarted(e.starts_at))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const past = rows
    .filter((e) => hasStarted(e.starts_at))
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));

  if (rows.length === 0)
    return (
      <div className="card p-8 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-subtle">
          <Icon name="calendar" className="size-5 text-muted" />
        </div>
        <p className="mt-4 text-sm text-muted">You have not registered for any events.</p>
        <Link href="/events" className="btn btn-primary mt-4">
          Browse events
        </Link>
      </div>
    );
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Upcoming · {upcoming.length}</h2>
        {upcoming.length === 0 ? (
          <p className="text-sm text-muted">Nothing upcoming.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {upcoming.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </div>
        )}
      </section>
      {past.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Past · {past.length}</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {past.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function MyEventsPage() {
  return (
    <>
      <div className="mb-6 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">My events</h1>
        <p className="text-sm text-muted">Events you registered for. Cancel any time before an event starts.</p>
      </div>
      <Suspense
        fallback={
          <div className="space-y-3">
            <div className="skeleton h-5 w-28" />
            <EventGridSkeleton count={3} />
          </div>
        }
      >
        <MyEvents />
      </Suspense>
    </>
  );
}
