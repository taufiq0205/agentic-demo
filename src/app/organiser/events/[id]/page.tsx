import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";
import { toEventRow } from "@/lib/events";
import { errorMessage } from "@/lib/errors";
import { hasStarted } from "@/lib/time";
import EventForm from "@/components/EventForm";
import ParticipantTable from "@/components/ParticipantTable";
import CancelEventDialog from "@/components/CancelEventDialog";

async function Manage({ params }: { params: PageProps<"/organiser/events/[id]">["params"] }) {
  const { id } = await params;
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase.from("events_with_seats").select("*").eq("id", id).maybeSingle();
  if (!data || data.organiser_id !== user.id) notFound();
  const event = toEventRow(data);

  const { data: profile } = await supabase
    .from("profiles")
    .select("organiser_status")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.organiser_status !== "approved") redirect("/organiser");

  const { data: participants, error } = await supabase.rpc("get_participants", { p_event_id: id });
  const editable = event.status === "active" && !hasStarted(event.starts_at);

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">
        {event.title}
        {event.status === "cancelled" && " (Cancelled)"}
      </h1>
      {event.status === "cancelled" && <p>Reason: {event.cancelled_reason}</p>}
      {editable ? (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Edit</h2>
          <EventForm event={event} />
        </section>
      ) : (
        <p>This event can no longer be edited.</p>
      )}
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Participants</h2>
        {error ? (
          <p role="alert" className="text-red-600">
            {errorMessage(error)}
          </p>
        ) : (
          <>
            <a href={`/organiser/events/${id}/participants.csv`} className="inline-block underline">
              Export CSV
            </a>
            <ParticipantTable rows={participants} />
          </>
        )}
      </section>
      {editable && (
        <CancelEventDialog eventId={id} title={event.title} registeredCount={event.registered_count} />
      )}
    </div>
  );
}

export default function ManageEventPage({ params }: PageProps<"/organiser/events/[id]">) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Manage params={params} />
    </Suspense>
  );
}
