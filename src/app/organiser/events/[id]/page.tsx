import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";
import { availability, isUpcoming, toEventRow } from "@/lib/events";
import { errorMessage } from "@/lib/errors";
import { formatKl } from "@/lib/time";
import Icon from "@/components/Icon";
import { DateTile, StateBadge } from "@/components/EventCard";
import EventForm, { EventFormSkeleton } from "@/components/EventForm";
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
  const state = availability(event);
  const editable = isUpcoming(state);

  return (
    <>
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 gap-4">
          <DateTile iso={event.starts_at} large />
          <div className="flex min-w-0 flex-col justify-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight wrap-break-word sm:text-3xl">{event.title}</h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted">
              <span className="flex items-center gap-1.5">
                <Icon name="clock" />
                <time dateTime={event.starts_at}>{formatKl(event.starts_at)}</time>
              </span>
              <StateBadge state={state} />
            </div>
          </div>
        </div>
        <Link href={`/e/${id}`} className="btn btn-ghost btn-sm -ml-3 self-start sm:ml-0">
          <Icon name="external" />
          View public page
        </Link>
      </header>
      {state === "cancelled" && (
        <p className="alert alert-danger mb-6">
          <Icon name="alert" className="mt-0.5 size-4" />
          <span className="min-w-0 wrap-break-word">Reason: {event.cancelled_reason}</span>
        </p>
      )}
      {/* Participants span both rows; the 1fr row absorbs a long list so the danger zone stays under the form. */}
      <div className="grid gap-6 lg:grid-cols-5 lg:grid-rows-[auto_1fr] lg:items-start">
        {editable ? (
          <section className="card p-4 sm:p-6 lg:col-span-3">
            <h2 className="mb-5 font-semibold">Event details</h2>
            <EventForm event={event} />
          </section>
        ) : (
          <p className="card p-6 text-sm text-muted lg:col-span-3">This event can no longer be edited.</p>
        )}
        <section className="card overflow-hidden lg:col-span-2 lg:row-span-2">
          <div className="flex items-center justify-between gap-3 border-b p-4">
            <div className="flex items-center gap-2">
              <h2 className="font-semibold">Participants</h2>
              <span className="badge badge-neutral tabular-nums">{event.registered_count}</span>
            </div>
            {!error && (
              <a href={`/organiser/events/${id}/participants.csv`} className="btn btn-secondary btn-sm">
                <Icon name="download" />
                Export CSV
              </a>
            )}
          </div>
          {error ? (
            <p role="alert" className="alert alert-danger m-4">
              <Icon name="alert" className="mt-0.5 size-4" />
              {errorMessage(error)}
            </p>
          ) : (
            <ParticipantTable rows={participants} />
          )}
        </section>
        {editable && (
          <section className="card border-rose-200 p-4 sm:p-6 lg:col-span-3 dark:border-rose-500/30">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <h2 className="font-semibold">Danger zone</h2>
                <p className="text-sm text-muted">
                  Cancelling notifies registered students. The event stays visible as cancelled with your reason.
                </p>
              </div>
              <CancelEventDialog eventId={id} title={event.title} registeredCount={event.registered_count} />
            </div>
          </section>
        )}
      </div>
    </>
  );
}

function ManageSkeleton() {
  return (
    <>
      <div className="mb-6 flex items-center gap-4">
        <div className="skeleton h-15 w-16 shrink-0 rounded-xl" />
        <div className="flex-1 space-y-2">
          <div className="skeleton h-8 w-2/3 max-w-sm" />
          <div className="skeleton h-4 w-40" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-5 lg:items-start">
        <div className="card space-y-5 p-4 sm:p-6 lg:col-span-3">
          <div className="skeleton h-5 w-28" />
          <EventFormSkeleton />
        </div>
        <div className="card space-y-3 p-4 lg:col-span-2">
          <div className="skeleton h-5 w-28" />
          <div className="skeleton h-10 rounded-lg" />
          <div className="skeleton h-10 rounded-lg" />
        </div>
      </div>
    </>
  );
}

export default function ManageEventPage({ params }: PageProps<"/organiser/events/[id]">) {
  return (
    <>
      <Link href="/organiser" className="btn btn-ghost btn-sm mb-4 -ml-3">
        <Icon name="arrowLeft" />
        Your events
      </Link>
      <Suspense fallback={<ManageSkeleton />}>
        <Manage params={params} />
      </Suspense>
    </>
  );
}
