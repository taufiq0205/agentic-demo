"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/errors";
import { klToUtc, utcToKlInput } from "@/lib/time";
import Icon from "@/components/Icon";

type Existing = {
  id: string;
  title: string;
  description: string;
  location: string;
  starts_at: string;
  capacity: number;
  registered_count: number;
};

/** Placeholder shaped like the form, for Suspense fallbacks. */
export function EventFormSkeleton() {
  return (
    <div className="space-y-5">
      <span className="sr-only">Loading…</span>
      {["h-10", "h-28", "h-10"].map((height, i) => (
        <div key={i} className="space-y-2">
          <div className="skeleton h-4 w-24" />
          <div className={`skeleton rounded-lg ${height}`} />
        </div>
      ))}
      <div className="grid gap-5 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="space-y-2">
            <div className="skeleton h-4 w-24" />
            <div className="skeleton h-10 rounded-lg" />
          </div>
        ))}
      </div>
      <div className="skeleton h-11 rounded-lg sm:h-10 sm:w-32" />
    </div>
  );
}

export default function EventForm({ event }: { event?: Existing }) {
  const router = useRouter();
  const id = useId();
  const [title, setTitle] = useState(event?.title ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [location, setLocation] = useState(event?.location ?? "");
  const [startsLocal, setStartsLocal] = useState(event ? utcToKlInput(event.starts_at) : "");
  const [capacity, setCapacity] = useState(String(event?.capacity ?? ""));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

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

  const counter = "hint text-right tabular-nums";
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <label htmlFor={`${id}-title`} className="label">
          Title
        </label>
        <input
          id={`${id}-title`}
          aria-describedby={`${id}-title-hint`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          required
          className="input"
        />
        <p id={`${id}-title-hint`} className={counter}>
          {title.length}/120
        </p>
      </div>
      <div>
        <label htmlFor={`${id}-description`} className="label">
          Description
        </label>
        <textarea
          id={`${id}-description`}
          aria-describedby={`${id}-description-hint`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={2000}
          rows={4}
          className="input min-h-28"
        />
        <p id={`${id}-description-hint`} className={counter}>
          {description.length}/2000
        </p>
      </div>
      <div>
        <label htmlFor={`${id}-location`} className="label">
          Location
        </label>
        <input
          id={`${id}-location`}
          aria-describedby={`${id}-location-hint`}
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          maxLength={200}
          required
          className="input"
        />
        <p id={`${id}-location-hint`} className={counter}>
          {location.length}/200
        </p>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-start`} className="label">
            Start
          </label>
          <input
            id={`${id}-start`}
            aria-describedby={`${id}-start-hint`}
            type="datetime-local"
            value={startsLocal}
            onChange={(e) => setStartsLocal(e.target.value)}
            required
            className="input"
          />
          <p id={`${id}-start-hint`} className="hint">
            Asia/Kuala_Lumpur
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-capacity`} className="label">
            Capacity
          </label>
          <input
            id={`${id}-capacity`}
            aria-describedby={event ? `${id}-capacity-hint` : undefined}
            type="number"
            min={1}
            step={1}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            required
            className="input"
          />
          {event && (
            <p id={`${id}-capacity-hint`} className="hint">
              {event.registered_count} registered. Capacity cannot go below this.
            </p>
          )}
        </div>
      </div>
      <button disabled={pending} className="btn btn-primary w-full sm:w-auto">
        {event ? (pending ? "Saving…" : "Save changes") : pending ? "Creating…" : "Create event"}
      </button>
      {error && (
        <p role="alert" className="alert alert-danger">
          <Icon name="alert" className="mt-0.5 size-4" />
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="alert alert-success">
          <Icon name="check" className="mt-0.5 size-4" />
          Saved
        </p>
      )}
    </form>
  );
}
