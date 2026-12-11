export const ERROR_MESSAGES = {
  not_authenticated: "Sign in to continue",
  not_found: "You cannot do that",
  not_approved: "You cannot do that",
  event_cancelled: "This event was cancelled",
  event_started: "This event has already started",
  event_full: "Sorry, this event just filled up",
  event_not_full: "This event still has seats",
  already_registered: "You are already registered",
  capacity_below_registered: "Capacity cannot be below the {registered} students already registered",
  invalid_input: "Check the form fields",
  reason_required: "Enter a reason (up to 500 characters)",
  already_cancelled: "This event is already cancelled",
  starts_at_in_past: "Choose a start time in the future",
} as const;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

const UNKNOWN_ERROR = "Something went wrong. Try again.";

// SQLSTATE for a failed table check, raised by a direct event insert.
const CHECK_VIOLATION = "23514";

function isErrorCode(value: string): value is ErrorCode {
  return Object.hasOwn(ERROR_MESSAGES, value);
}

function registeredCount(details: string | null | undefined): number | null {
  try {
    const parsed: unknown = JSON.parse(details ?? "");
    if (typeof parsed === "object" && parsed !== null && "registered" in parsed) {
      const { registered } = parsed;
      if (typeof registered === "number") return registered;
    }
  } catch {
    // Fall through: malformed details.
  }
  return null;
}

export function errorMessage(error: {
  message: string;
  details?: string | null;
  code?: string;
}): string {
  if (error.code === CHECK_VIOLATION) return ERROR_MESSAGES.invalid_input;
  if (!isErrorCode(error.message)) return UNKNOWN_ERROR;

  if (error.message === "capacity_below_registered") {
    const count = registeredCount(error.details);
    if (count === null) return UNKNOWN_ERROR;
    return ERROR_MESSAGES.capacity_below_registered.replace("{registered}", String(count));
  }
  return ERROR_MESSAGES[error.message];
}
