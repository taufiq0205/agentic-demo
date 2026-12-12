import { Suspense } from "react";
import { createServerClient } from "@/lib/supabase/server";
import { toEventRow } from "@/lib/events";
import EventList, { EventGridSkeleton } from "@/components/EventList";

async function Events() {
  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from("events_with_seats")
    .select("*")
    .gt("starts_at", new Date().toISOString())
    .order("starts_at", { ascending: true });
  if (error) throw error;
  return <EventList events={data.map(toEventRow)} />;
}

export default function EventsPage() {
  return (
    <>
      <div className="mb-6 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Upcoming events</h1>
        <p className="text-sm text-muted">
          Register any time before an event starts. Times are in Kuala Lumpur (MYT).
        </p>
      </div>
      <Suspense
        fallback={
          <div className="space-y-4">
            {/* Same height as the search input on each breakpoint. */}
            <div className="skeleton h-10.5 rounded-lg sm:h-9.5" />
            <EventGridSkeleton count={6} />
          </div>
        }
      >
        <Events />
      </Suspense>
    </>
  );
}
