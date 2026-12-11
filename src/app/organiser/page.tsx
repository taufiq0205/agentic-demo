import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";
import { toEventRow } from "@/lib/events";
import { formatKl } from "@/lib/time";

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
    <div className="space-y-4">
      {revoked && (
        <p role="status" className="rounded bg-yellow-100 p-3 text-yellow-900">
          Your organiser access is not active
        </p>
      )}
      {!revoked && (
        <Link href="/organiser/events/new" className="inline-block rounded bg-foreground px-4 py-2 text-background">
          New event
        </Link>
      )}
      {events.length === 0 && <p>No events yet.</p>}
      <ul className="space-y-3">
        {events.map((e) => (
          <li key={e.id} className="rounded border p-4">
            <h2 className="font-semibold">
              {e.title}
              {e.status === "cancelled" && " (Cancelled)"}
            </h2>
            <p className="text-sm">{formatKl(e.starts_at)}</p>
            <p className="text-sm">
              {e.registered_count} registered, {e.seats_left} seats left
            </p>
            {!revoked && (
              <Link href={`/organiser/events/${e.id}`} className="text-sm underline">
                Manage
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function OrganiserPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Your events</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <OrganiserEvents />
      </Suspense>
    </div>
  );
}
