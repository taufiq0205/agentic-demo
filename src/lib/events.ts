import type { Database } from "@/lib/database.types";
import { hasStarted } from "./time";

type EventsWithSeatsRow = Database["public"]["Views"]["events_with_seats"]["Row"];

type NonNullFields<T> = { [K in keyof T]: NonNullable<T[K]> };

export type EventRow = NonNullFields<Omit<EventsWithSeatsRow, "cancelled_reason">> & {
  cancelled_reason: string | null;
};

// The view computes these with count() and exists(), which never return null.
export function toEventRow(row: EventsWithSeatsRow): EventRow {
  return {
    ...row,
    registered_count: row.registered_count ?? 0,
    seats_left: row.seats_left ?? 0,
    is_registered: row.is_registered ?? false,
    is_requested: row.is_requested ?? false,
  };
}

/** Whether an event takes registrations now. Checked in the database functions' guard order. */
export type Availability = "cancelled" | "started" | "full" | "open";

export function availability(
  event: Pick<EventRow, "status" | "starts_at" | "seats_left">,
  nowMs: number = Date.now(),
): Availability {
  if (event.status === "cancelled") return "cancelled";
  if (hasStarted(event.starts_at, nowMs)) return "started";
  return event.seats_left <= 0 ? "full" : "open";
}

/** The design's "Upcoming" state: active and not started, whether or not seats are left. */
export function isUpcoming(state: Availability): boolean {
  return state === "open" || state === "full";
}

export function seatsLabel(seatsLeft: number): string {
  return `${seatsLeft} ${seatsLeft === 1 ? "seat" : "seats"} left`;
}
