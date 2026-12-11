import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";
import { formatKl } from "@/lib/time";

async function loadEvent(id: string) {
  const supabase = await createServerClient();
  const { data } = await supabase.rpc("get_public_event", { p_event_id: id });
  return { supabase, event: data?.[0] ?? null };
}

function describe(event: { starts_at: string; status: string; seats_left: number }) {
  const when = formatKl(event.starts_at);
  return event.status === "cancelled" ? `${when}. Cancelled.` : `${when}. ${event.seats_left} ${event.seats_left === 1 ? "seat" : "seats"} left.`;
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

  return (
    <article className="space-y-3">
      <h1 className="text-2xl font-semibold">{event.title}</h1>
      <p>{formatKl(event.starts_at)} (Asia/Kuala_Lumpur)</p>
      <p>{event.status === "cancelled" ? "Cancelled" : `${event.seats_left} ${event.seats_left === 1 ? "seat" : "seats"} left`}</p>
      {user ? (
        <Link href={`/events/${event.id}`} className="underline">
          View event
        </Link>
      ) : (
        <Link href="/login" className="inline-block rounded bg-foreground px-4 py-2 text-background">
          Sign in to register
        </Link>
      )}
    </article>
  );
}

export default function PublicEventPage({ params }: PageProps<"/e/[id]">) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Share params={params} />
    </Suspense>
  );
}
