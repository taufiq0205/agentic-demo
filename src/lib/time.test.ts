import { describe, expect, it } from "vitest";
import { formatCountdown, formatKl, hasStarted, klParts, klToUtc, utcToKlInput } from "./time";

describe("klToUtc", () => {
  it("subtracts eight hours", () => {
    expect(klToUtc("2026-12-12T09:30")).toBe("2026-12-12T01:30:00.000Z");
  });

  it("crosses the date line backwards", () => {
    expect(klToUtc("2027-01-01T07:15")).toBe("2026-12-31T23:15:00.000Z");
  });

  it("accepts seconds", () => {
    expect(klToUtc("2026-12-12T09:30:45")).toBe("2026-12-12T01:30:45.000Z");
  });

  it("rejects malformed input", () => {
    expect(() => klToUtc("")).toThrow(RangeError);
    expect(() => klToUtc("2026-12-12")).toThrow(RangeError);
    expect(() => klToUtc("2026-13-40T25:99")).toThrow(RangeError);
    expect(() => klToUtc("2026-02-30T09:30")).toThrow(RangeError);
  });
});

describe("utcToKlInput", () => {
  it("adds eight hours and drops seconds", () => {
    expect(utcToKlInput("2026-12-31T23:15:30.000Z")).toBe("2027-01-01T07:15");
  });

  it("accepts a Postgres timestamptz string", () => {
    expect(utcToKlInput("2026-12-12T01:30:00+00:00")).toBe("2026-12-12T09:30");
  });

  it("round trips with klToUtc", () => {
    for (const local of ["2026-12-12T09:30", "2027-01-01T00:00", "2026-02-28T23:59"]) {
      expect(utcToKlInput(klToUtc(local))).toBe(local);
    }
  });
});

describe("formatKl", () => {
  it("formats as DD Mon YYYY, HH24:MI in Kuala Lumpur time", () => {
    expect(formatKl("2026-12-12T01:30:00Z")).toBe("12 Dec 2026, 09:30");
    expect(formatKl("2026-12-31T16:05:00Z")).toBe("01 Jan 2027, 00:05");
    expect(formatKl("2026-06-03T13:00:00Z")).toBe("03 Jun 2026, 21:00");
  });

  it("rejects an invalid time", () => {
    expect(() => formatKl("not a time")).toThrow(RangeError);
  });
});

describe("klParts", () => {
  it("splits a time into Kuala Lumpur calendar pieces", () => {
    expect(klParts("2026-12-15T11:30:00Z")).toEqual({
      weekday: "Tue",
      day: 15,
      month: "Dec",
      year: 2026,
      time: "19:30",
    });
  });

  it("uses the Kuala Lumpur day when UTC is still on the previous day", () => {
    expect(klParts("2026-12-31T16:05:00Z")).toMatchObject({ weekday: "Fri", day: 1, month: "Jan", year: 2027 });
  });
});

describe("formatCountdown", () => {
  const start = "2026-12-12T01:30:00.000Z";
  const startMs = Date.parse(start);

  it("shows days, hours, and minutes before the start", () => {
    const before = startMs - (2 * 1440 + 3 * 60 + 4) * 60_000;
    expect(formatCountdown(start, before)).toBe("2d 3h 4m");
  });

  it("shows 1m in the last partial minute", () => {
    expect(formatCountdown(start, startMs - 1)).toBe("0d 0h 1m");
  });

  it("shows Started exactly at the start time", () => {
    expect(formatCountdown(start, startMs)).toBe("Started");
  });

  it("shows Started after the start time", () => {
    expect(formatCountdown(start, startMs + 60_000)).toBe("Started");
  });
});

describe("hasStarted", () => {
  const start = "2026-12-12T01:30:00.000Z";
  const startMs = Date.parse(start);

  it("is false before and true from the start time", () => {
    expect(hasStarted(start, startMs - 1)).toBe(false);
    expect(hasStarted(start, startMs)).toBe(true);
  });
});
