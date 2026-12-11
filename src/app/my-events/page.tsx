import { Suspense } from "react";
import { createServerClient } from "@/lib/supabase/server";
import { toEventRow } from "@/lib/events";
import { hasStarted } from "@/lib/time";
import EventCard from "@/components/EventCard";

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

  if (rows.length === 0) return <p>You have not registered for any events.</p>;
  return (
    <>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Upcoming</h2>
        {upcoming.length === 0 && <p>Nothing upcoming.</p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {upcoming.map((e) => (
            <EventCard key={e.id} event={e} />
          ))}
        </div>
      </section>
      {past.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Past</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {past.map((e) => (
              <EventCard key={e.id} event={e} showActions={false} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export default function MyEventsPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">My events</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <MyEvents />
      </Suspense>
    </div>
  );
}
