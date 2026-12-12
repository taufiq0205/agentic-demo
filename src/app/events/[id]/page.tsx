import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";
import { availability, isUpcoming, toEventRow } from "@/lib/events";
import { formatKl } from "@/lib/time";
import Countdown from "@/components/Countdown";
import Icon from "@/components/Icon";
import { DateTile, EventActions, RegisteredBadge, SeatMeter, StateBadge } from "@/components/EventCard";

async function Detail({ params }: { params: PageProps<"/events/[id]">["params"] }) {
  const { id } = await params;
  const supabase = await createServerClient();
  const { data } = await supabase.from("events_with_seats").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const event = toEventRow(data);
  const state = availability(event);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
      <article className="min-w-0 space-y-6">
        <header className="flex gap-4">
          <DateTile iso={event.starts_at} large />
          <div className="flex min-w-0 flex-col justify-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight wrap-break-word sm:text-3xl">{event.title}</h1>
            <div className="flex flex-wrap gap-1.5 empty:hidden">
              <StateBadge state={state} />
              {event.is_registered && <RegisteredBadge />}
            </div>
          </div>
        </header>
        <ul className="card divide-y">
          <li className="flex gap-3 p-4">
            <Icon name="calendar" className="mt-0.5 size-5 text-muted" />
            <div className="space-y-2">
              <p>
                <time dateTime={event.starts_at} className="font-medium">
                  {formatKl(event.starts_at)}
                </time>{" "}
                <span className="text-muted">(Asia/Kuala_Lumpur)</span>
              </p>
              {/* After the start the header badge already says Started. */}
              {isUpcoming(state) && <Countdown startsAt={event.starts_at} />}
            </div>
          </li>
          <li className="flex gap-3 p-4">
            <Icon name="pin" className="mt-0.5 size-5 text-muted" />
            <p className="min-w-0 wrap-break-word">{event.location}</p>
          </li>
        </ul>
        {event.description && (
          <section className="space-y-2">
            <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">About</h2>
            <p className="wrap-break-word whitespace-pre-wrap">{event.description}</p>
          </section>
        )}
      </article>
      <aside className="card space-y-4 p-4 lg:sticky lg:top-20">
        <h2 className="font-semibold">Registration</h2>
        {state === "cancelled" && (
          <p role="status" className="alert alert-danger">
            <Icon name="alert" className="mt-0.5 size-4" />
            <span className="min-w-0 wrap-break-word">Cancelled. Reason: {event.cancelled_reason}</span>
          </p>
        )}
        {isUpcoming(state) && <SeatMeter registered={event.registered_count} capacity={event.capacity} />}
        {event.is_registered && (
          <p className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            <Icon name="check" />
            You are registered
          </p>
        )}
        <EventActions event={event} state={state} />
        {state === "started" && <p className="text-sm text-muted">Registration closed when the event started.</p>}
      </aside>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
      <div className="space-y-6">
        <span className="sr-only">Loading…</span>
        <div className="flex items-center gap-4">
          <div className="skeleton h-15 w-16 shrink-0 rounded-xl" />
          <div className="skeleton h-8 w-2/3" />
        </div>
        <div className="card divide-y">
          <div className="flex gap-3 p-4">
            <div className="skeleton size-5" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-5 w-56 max-w-full" />
              <div className="skeleton h-5 w-28" />
            </div>
          </div>
          <div className="flex gap-3 p-4">
            <div className="skeleton size-5" />
            <div className="skeleton h-5 w-40" />
          </div>
        </div>
      </div>
      <div className="card space-y-4 p-4">
        <div className="skeleton h-5 w-28" />
        <div className="space-y-1.5">
          <div className="skeleton h-1.5 rounded-full" />
          <div className="skeleton h-4" />
        </div>
        <div className="skeleton h-11 rounded-lg sm:h-10" />
      </div>
    </div>
  );
}

export default function EventPage({ params }: PageProps<"/events/[id]">) {
  return (
    <>
      <Link href="/events" className="btn btn-ghost btn-sm mb-4 -ml-3">
        <Icon name="arrowLeft" />
        All events
      </Link>
      <Suspense fallback={<DetailSkeleton />}>
        <Detail params={params} />
      </Suspense>
    </>
  );
}
