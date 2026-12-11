import { describe, expect, it } from "vitest";
import { errorMessage } from "./errors";

// Codes and messages from the Function contract in the design document.
const CONTRACT: [string, string][] = [
  ["not_authenticated", "Sign in to continue"],
  ["not_found", "You cannot do that"],
  ["not_approved", "You cannot do that"],
  ["event_cancelled", "This event was cancelled"],
  ["event_started", "This event has already started"],
  ["event_full", "Sorry, this event just filled up"],
  ["event_not_full", "This event still has seats"],
  ["already_registered", "You are already registered"],
  ["invalid_input", "Check the form fields"],
  ["reason_required", "Enter a reason (up to 500 characters)"],
  ["already_cancelled", "This event is already cancelled"],
  ["starts_at_in_past", "Choose a start time in the future"],
];

describe("errorMessage", () => {
  it.each(CONTRACT)("maps %s to its message", (code, message) => {
    expect(errorMessage({ message: code, details: "", code: "P0001" })).toBe(message);
  });

  it("fills the registered count from a JSON details string", () => {
    expect(
      errorMessage({
        message: "capacity_below_registered",
        details: '{"registered": 7}',
        code: "P0001",
      }),
    ).toBe("Capacity cannot be below the 7 students already registered");
  });

  it("falls back when capacity details are missing or malformed", () => {
    expect(errorMessage({ message: "capacity_below_registered", details: "" })).toBe(
      "Something went wrong. Try again.",
    );
    expect(errorMessage({ message: "capacity_below_registered", details: "{oops" })).toBe(
      "Something went wrong. Try again.",
    );
  });

  it("maps SQLSTATE 23514 to the invalid_input message", () => {
    expect(
      errorMessage({
        message: 'new row for relation "events" violates check constraint "events_capacity_check"',
        code: "23514",
      }),
    ).toBe("Check the form fields");
  });

  it("maps unknown codes to the generic message", () => {
    expect(errorMessage({ message: "something_else" })).toBe("Something went wrong. Try again.");
    expect(errorMessage({ message: "toString" })).toBe("Something went wrong. Try again.");
  });
});
