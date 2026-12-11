"use client";

import { useState } from "react";
import type { EventRow } from "@/lib/events";
import EventCard from "@/components/EventCard";

export default function EventList({ events }: { events: EventRow[] }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q
    ? events.filter((e) => e.title.toLowerCase().includes(q) || e.location.toLowerCase().includes(q))
    : events;

  return (
    <div className="space-y-4">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search title or location"
        aria-label="Search events"
        className="w-full rounded border p-2"
      />
      {shown.length === 0 ? (
        <p>No events found.</p>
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
