import Link from "next/link";
import type { EventRow } from "@/lib/events";
import { formatKl } from "@/lib/time";
import RegisterButton from "@/components/RegisterButton";
import NotifyMeButton from "@/components/NotifyMeButton";

export default function EventCard({
  event,
  showActions = true,
}: {
  event: EventRow;
  showActions?: boolean;
}) {
  const cancelled = event.status === "cancelled";
  const full = !cancelled && event.seats_left <= 0;
  const canRegister = showActions && !cancelled && (event.is_registered || !full);
  const canNotify = showActions && full && !event.is_registered;

  return (
    <article className="flex flex-col gap-2 rounded border p-4">
      <h2 className="text-lg font-semibold">
        <Link href={`/events/${event.id}`} className="underline">
          {event.title}
        </Link>
      </h2>
      <p className="text-sm">{formatKl(event.starts_at)}</p>
      <p className="text-sm">{event.location}</p>
      <div className="flex flex-wrap gap-2 text-sm">
        {cancelled ? (
          <span className="rounded bg-red-100 px-2 text-red-800">Cancelled</span>
        ) : (
          <span>{full ? "Full" : `${event.seats_left} ${event.seats_left === 1 ? "seat" : "seats"} left`}</span>
        )}
        {event.is_registered && <span className="rounded bg-green-100 px-2 text-green-800">registered</span>}
      </div>
      {cancelled && event.cancelled_reason && (
        <p className="text-sm">Reason: {event.cancelled_reason}</p>
      )}
      {canRegister && <RegisterButton eventId={event.id} isRegistered={event.is_registered} />}
      {canNotify && <NotifyMeButton eventId={event.id} isRequested={event.is_requested} />}
    </article>
  );
}
