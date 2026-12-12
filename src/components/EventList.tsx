"use client";

import { useState } from "react";
import type { EventRow } from "@/lib/events";
import EventCard from "@/components/EventCard";
import Icon from "@/components/Icon";

/** Placeholder grid shaped like EventCard, for Suspense fallbacks. */
export function EventGridSkeleton({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <span className="sr-only">Loading…</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card flex flex-col gap-4 p-4">
          <div className="flex gap-3">
            <div className="skeleton h-13 w-12 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2 pt-1">
              <div className="skeleton h-4 w-3/4" />
              <div className="skeleton h-3.5 w-1/2" />
            </div>
          </div>
          <div className="skeleton h-1.5 rounded-full" />
          <div className="skeleton h-11 rounded-lg sm:h-10" />
        </div>
      ))}
    </div>
  );
}

export default function EventList({ events }: { events: EventRow[] }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q
    ? events.filter((e) => e.title.toLowerCase().includes(q) || e.location.toLowerCase().includes(q))
    : events;

  return (
    <div className="space-y-4">
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search title or location"
          aria-label="Search events"
          className="input pl-9"
        />
      </div>
      {q && (
        <p role="status" className="text-sm text-muted">
          {shown.length} {shown.length === 1 ? "event" : "events"}
        </p>
      )}
      {shown.length === 0 ? (
        <div className="card p-8 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-subtle">
            <Icon name="search" className="size-5 text-muted" />
          </div>
          <p className="mt-4 text-sm text-muted">No events found.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((e) => (
            <EventCard key={e.id} event={e} />
          ))}
        </div>
      )}
    </div>
  );
}
