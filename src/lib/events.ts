import type { Database } from "@/lib/database.types";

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
