import Link from "next/link";
import { availability, isUpcoming, seatsLabel, type Availability, type EventRow } from "@/lib/events";
import { klParts } from "@/lib/time";
import Icon from "@/components/Icon";
import RegisterButton from "@/components/RegisterButton";
import NotifyMeButton from "@/components/NotifyMeButton";

/** Calendar tile with the month and day in Kuala Lumpur time. */
export function DateTile({ iso, large = false }: { iso: string; large?: boolean }) {
  const { month, day } = klParts(iso);
  return (
    <div
      className={`flex shrink-0 flex-col self-start overflow-hidden rounded-xl border bg-surface text-center ${large ? "w-16" : "w-12"}`}
    >
      <span className="bg-subtle py-0.5 text-[10px] font-semibold tracking-wider text-accent uppercase">
        {month}
      </span>
      <span className={`font-semibold leading-none tabular-nums ${large ? "py-2 text-2xl" : "py-1.5 text-lg"}`}>
        {day}
      </span>
    </div>
  );
}

/** Seats taken as a bar, with the counts. Amber when a fifth or less is left. */
export function SeatMeter({ registered, capacity }: { registered: number; capacity: number }) {
  const left = capacity - registered;
  const low = left > 0 && left / capacity <= 0.2;
  const fill = left <= 0 ? "bg-zinc-400 dark:bg-zinc-500" : low ? "bg-amber-500" : "bg-primary";
  return (
    <div className="space-y-1.5">
      <div className="h-1.5 overflow-hidden rounded-full bg-subtle" aria-hidden="true">
        <div
          className={`h-full rounded-full ${fill}`}
          style={{ width: `${Math.min(100, (registered / capacity) * 100)}%` }}
        />
      </div>
      <div className="flex justify-between gap-2 text-xs text-muted tabular-nums">
        <span>
          {registered} / {capacity} registered
        </span>
        <span className={low ? "font-medium text-amber-700 dark:text-amber-400" : left <= 0 ? "font-medium text-foreground" : ""}>
          {left <= 0 ? "Full" : seatsLabel(left)}
        </span>
      </div>
    </div>
  );
}

/** Badge for the states that close registration. Open and full events get none. */
export function StateBadge({ state }: { state: Availability }) {
  if (state === "cancelled") return <span className="badge badge-danger">Cancelled</span>;
  if (state === "started") return <span className="badge badge-neutral">Started</span>;
  return null;
}

export function RegisteredBadge() {
  return (
    <span className="badge badge-success">
      <Icon name="check" className="size-3.5" />
      Registered
    </span>
  );
}

/** The one action a student has on an event, if any. */
export function EventActions({ event, state }: { event: EventRow; state: Availability }) {
  if (!isUpcoming(state)) return null;
  if (event.is_registered) return <RegisterButton eventId={event.id} isRegistered />;
  if (state === "full") return <NotifyMeButton eventId={event.id} isRequested={event.is_requested} />;
  return <RegisterButton eventId={event.id} isRegistered={false} />;
}

export default function EventCard({ event }: { event: EventRow }) {
  const state = availability(event);
  const { weekday, time } = klParts(event.starts_at);

  return (
    <article className="card relative flex flex-col gap-4 p-4 transition-shadow hover:shadow-md">
      <div className="flex gap-3">
        <DateTile iso={event.starts_at} />
        <div className="min-w-0 space-y-1">
          <h2 className="font-semibold leading-snug">
            {/* The link covers the card; the actions below sit above it. */}
            <Link href={`/events/${event.id}`} className="line-clamp-2 after:absolute after:inset-0 after:rounded-2xl">
              {event.title}
            </Link>
          </h2>
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <Icon name="clock" />
            <time dateTime={event.starts_at}>
              {weekday}, {time}
            </time>
          </p>
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <Icon name="pin" />
            <span className="truncate">{event.location}</span>
          </p>
        </div>
      </div>
      {(!isUpcoming(state) || event.is_registered) && (
        <div className="flex flex-wrap gap-1.5">
          <StateBadge state={state} />
          {event.is_registered && <RegisteredBadge />}
        </div>
      )}
      {state === "cancelled" && event.cancelled_reason && (
        <p className="text-sm text-muted">Reason: {event.cancelled_reason}</p>
      )}
      {/* Seats left mean nothing once registration has closed. */}
      {isUpcoming(state) && <SeatMeter registered={event.registered_count} capacity={event.capacity} />}
      <div className="relative z-10 mt-auto empty:hidden">
        <EventActions event={event} state={state} />
      </div>
    </article>
  );
}
