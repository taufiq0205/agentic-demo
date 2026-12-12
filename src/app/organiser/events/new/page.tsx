import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";
import EventForm, { EventFormSkeleton } from "@/components/EventForm";
import Icon from "@/components/Icon";

async function Guard() {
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
  if (profile?.organiser_status !== "approved") redirect("/organiser");
  return <EventForm />;
}

export default function NewEventPage() {
  return (
    <div className="max-w-2xl">
      <Link href="/organiser" className="btn btn-ghost btn-sm mb-4 -ml-3">
        <Icon name="arrowLeft" />
        Your events
      </Link>
      <div className="mb-6 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">New event</h1>
        <p className="text-sm text-muted">Times are in Kuala Lumpur (MYT).</p>
      </div>
      <div className="card p-4 sm:p-6">
        <Suspense fallback={<EventFormSkeleton />}>
          <Guard />
        </Suspense>
      </div>
    </div>
  );
}
