import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";
import EventForm from "@/components/EventForm";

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
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">New event</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Guard />
      </Suspense>
    </div>
  );
}
