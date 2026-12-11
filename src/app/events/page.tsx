import { Suspense } from "react";
import { createServerClient } from "@/lib/supabase/server";
import { toEventRow } from "@/lib/events";
import EventList from "@/components/EventList";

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
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Upcoming events</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Events />
      </Suspense>
    </div>
  );
}
