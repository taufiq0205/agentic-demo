"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/errors";
import { klToUtc, utcToKlInput } from "@/lib/time";

type Existing = {
  id: string;
  title: string;
  description: string;
  location: string;
  starts_at: string;
  capacity: number;
  registered_count: number;
};

export default function EventForm({ event }: { event?: Existing }) {
  const router = useRouter();
  const [title, setTitle] = useState(event?.title ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [location, setLocation] = useState(event?.location ?? "");
  const [startsLocal, setStartsLocal] = useState(event ? utcToKlInput(event.starts_at) : "");
  const [capacity, setCapacity] = useState(String(event?.capacity ?? ""));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  // Returns an error message, or null and the UTC start time.
  function validate(): { error: string } | { startsAt: string; capacity: number } {
    if (!title.trim() || !location.trim()) return { error: "Title and location are required" };
    if (title.length > 120) return { error: "Title can be at most 120 characters" };
    if (location.length > 200) return { error: "Location can be at most 200 characters" };
    if (description.length > 2000) return { error: "Description can be at most 2000 characters" };
    const cap = Number(capacity);
    if (!Number.isInteger(cap) || cap < 1) return { error: "Capacity must be at least 1" };
    let startsAt: string;
    try {
      startsAt = klToUtc(startsLocal);
    } catch {
      return { error: "Enter a valid start time" };
    }
    // An unchanged start keeps the stored value, so seconds are not lost.
    const unchanged = event && startsLocal === utcToKlInput(event.starts_at);
    if (unchanged) return { startsAt: event.starts_at, capacity: cap };
    if (Date.parse(startsAt) <= Date.now()) return { error: "Choose a start time in the future" };
    return { startsAt, capacity: cap };
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const v = validate();
    if ("error" in v) {
      setError(v.error);
      return;
    }
    setPending(true);
    const supabase = createBrowserClient();
    const fields = {
      title: title.trim(),
      description,
      location: location.trim(),
      starts_at: v.startsAt,
      capacity: v.capacity,
    };

    if (event) {
      const { error } = await supabase.rpc("update_event", {
        p_event_id: event.id,
        p_title: fields.title,
        p_description: fields.description,
        p_location: fields.location,
        p_starts_at: fields.starts_at,
        p_capacity: fields.capacity,
      });
      setPending(false);
      if (error) setError(errorMessage(error));
      else {
        setSaved(true);
        router.refresh();
      }
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setPending(false);
      setError(errorMessage({ message: "not_authenticated" }));
      return;
    }
    const { data, error } = await supabase
      .from("events")
      .insert({ organiser_id: user.id, ...fields })
      .select("id")
      .single();
    if (error) {
      setPending(false);
      setError(errorMessage(error));
      return;
    }
    router.push(`/organiser/events/${data.id}`);
  }

  const input = "mt-1 w-full rounded border p-2";
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block">
        <span className="text-sm">Title</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required className={input} />
      </label>
      <label className="block">
        <span className="text-sm">Description</span>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} rows={4} className={input} />
      </label>
      <label className="block">
        <span className="text-sm">Location</span>
        <input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={200} required className={input} />
      </label>
      <label className="block">
        <span className="text-sm">Start (Asia/Kuala_Lumpur)</span>
        <input type="datetime-local" value={startsLocal} onChange={(e) => setStartsLocal(e.target.value)} required className={input} />
      </label>
      <label className="block">
        <span className="text-sm">
          Capacity{event && ` (${event.registered_count} registered)`}
        </span>
        <input type="number" min={1} step={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} required className={input} />
      </label>
      <button disabled={pending} className="rounded bg-foreground px-4 py-2 text-background disabled:opacity-50">
        {event ? "Save changes" : "Create event"}
      </button>
      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}
      {saved && <p role="status">Saved</p>}
    </form>
  );
}
