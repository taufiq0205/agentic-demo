import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";
import { availability, seatsLabel } from "@/lib/events";
import { formatKl } from "@/lib/time";
import Icon from "@/components/Icon";
import { DateTile, StateBadge } from "@/components/EventCard";

async function loadEvent(id: string) {
  const supabase = await createServerClient();
  const { data } = await supabase.rpc("get_public_event", { p_event_id: id });
  return { supabase, event: data?.[0] ?? null };
}

function describe(event: { starts_at: string; status: string; seats_left: number }) {
  const when = formatKl(event.starts_at);
  return event.status === "cancelled" ? `${when}. Cancelled.` : `${when}. ${seatsLabel(event.seats_left)}.`;
}

export async function generateMetadata({ params }: PageProps<"/e/[id]">): Promise<Metadata> {
  const { id } = await params;
  const { event } = await loadEvent(id);
  if (!event) return { title: "Event not found" };
  const description = describe(event);
  return {
    title: event.title,
    description,
    openGraph: { title: event.title, description },
  };
}

async function Share({ params }: { params: PageProps<"/e/[id]">["params"] }) {
  const { id } = await params;
  const { supabase, event } = await loadEvent(id);
  if (!event) notFound();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const state = availability(event);

  return (
    <article className="card mx-auto max-w-lg overflow-hidden">
      <div className="flex items-center gap-2 border-b bg-subtle px-6 py-3 text-xs font-medium text-muted">
        <span className="flex size-5 items-center justify-center rounded-md bg-primary text-white">
          <Icon name="calendar" className="size-3" />
        </span>
        Student Events
      </div>
      <div className="space-y-5 p-6">
        <div className="flex items-center gap-4">
          <DateTile iso={event.starts_at} large />
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight wrap-break-word">{event.title}</h1>
        </div>
        <ul className="space-y-2 text-sm">
          <li className="flex items-center gap-2">
            <Icon name="clock" className="size-4 text-muted" />
            <span>
              <time dateTime={event.starts_at}>{formatKl(event.starts_at)}</time> (Asia/Kuala_Lumpur)
            </span>
          </li>
          <li className="flex items-center gap-2">
            <Icon name="users" className="size-4 text-muted" />
            {state === "cancelled" ? (
              <StateBadge state={state} />
            ) : (
              <span>{state === "started" ? "Started" : state === "full" ? "Full" : seatsLabel(event.seats_left)}</span>
            )}
          </li>
        </ul>
        {user ? (
          <Link href={`/events/${event.id}`} className="btn btn-secondary w-full">
            View event
          </Link>
        ) : (
          <Link href="/login" className="btn btn-primary w-full">
            Sign in to register
          </Link>
        )}
      </div>
    </article>
  );
}

function ShareSkeleton() {
  return (
    <div className="card mx-auto max-w-lg overflow-hidden">
      <span className="sr-only">Loading…</span>
      <div className="h-11 border-b bg-subtle" />
      <div className="space-y-5 p-6">
        <div className="flex items-center gap-4">
          <div className="skeleton h-15 w-16 shrink-0 rounded-xl" />
          <div className="skeleton h-8 flex-1" />
        </div>
        <div className="space-y-2">
          <div className="skeleton h-5 w-2/3" />
          <div className="skeleton h-5 w-1/3" />
        </div>
        <div className="skeleton h-11 rounded-lg sm:h-10" />
      </div>
    </div>
  );
}

export default function PublicEventPage({ params }: PageProps<"/e/[id]">) {
  return (
    <Suspense fallback={<ShareSkeleton />}>
      <Share params={params} />
    </Suspense>
  );
}
