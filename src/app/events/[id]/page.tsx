import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";
import { toEventRow } from "@/lib/events";
import { formatKl, hasStarted } from "@/lib/time";
import Countdown from "@/components/Countdown";
import RegisterButton from "@/components/RegisterButton";
import NotifyMeButton from "@/components/NotifyMeButton";

async function Detail({ params }: { params: PageProps<"/events/[id]">["params"] }) {
  const { id } = await params;
  const supabase = await createServerClient();
  const { data } = await supabase.from("events_with_seats").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const event = toEventRow(data);

  const cancelled = event.status === "cancelled";
  const started = hasStarted(event.starts_at);
  const full = event.seats_left <= 0;

  return (
    <article className="space-y-3">
      <h1 className="text-2xl font-semibold">{event.title}</h1>
      <p>
        {formatKl(event.starts_at)} (Asia/Kuala_Lumpur)
        {!cancelled && (
          <>
            {" · "}
            <Countdown startsAt={event.starts_at} />
          </>
        )}
      </p>
      <p>{event.location}</p>
      {event.description && <p className="whitespace-pre-wrap">{event.description}</p>}
      {cancelled ? (
        <p role="status" className="text-red-700">
          Cancelled. Reason: {event.cancelled_reason}
        </p>
      ) : (
        <p>{full ? "Full" : `${event.seats_left} ${event.seats_left === 1 ? "seat" : "seats"} left`}</p>
      )}
      {event.is_registered && <p className="font-medium">You are registered</p>}
      {!cancelled && !started && (event.is_registered || !full) && (
        <RegisterButton eventId={event.id} isRegistered={event.is_registered} />
      )}
      {!cancelled && !started && full && !event.is_registered && (
        <NotifyMeButton eventId={event.id} isRequested={event.is_requested} />
      )}
    </article>
  );
}

export default function EventPage({ params }: PageProps<"/events/[id]">) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Detail params={params} />
    </Suspense>
  );
}
