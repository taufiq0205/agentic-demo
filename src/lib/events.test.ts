import { describe, expect, it } from "vitest";
import { availability, isUpcoming, seatsLabel } from "./events";

describe("availability", () => {
  const startsAt = "2026-12-15T11:30:00.000Z";
  const startMs = Date.parse(startsAt);
  const event = { status: "active" as const, starts_at: startsAt, seats_left: 3 };

  it("is open when seats are left before the start", () => {
    expect(availability(event, startMs - 1)).toBe("open");
  });

  it("is full when no seats are left", () => {
    expect(availability({ ...event, seats_left: 0 }, startMs - 1)).toBe("full");
  });

  it("is started from the start time on, even when full", () => {
    expect(availability({ ...event, seats_left: 0 }, startMs)).toBe("started");
  });

  it("is cancelled before any other state", () => {
    expect(availability({ ...event, status: "cancelled", seats_left: 0 }, startMs + 1)).toBe("cancelled");
  });
});

describe("isUpcoming", () => {
  it("covers open and full events only", () => {
    expect(isUpcoming("open")).toBe(true);
    expect(isUpcoming("full")).toBe(true);
    expect(isUpcoming("started")).toBe(false);
    expect(isUpcoming("cancelled")).toBe(false);
  });
});

describe("seatsLabel", () => {
  it("uses the singular for one seat", () => {
    expect(seatsLabel(1)).toBe("1 seat left");
    expect(seatsLabel(30)).toBe("30 seats left");
  });
});
