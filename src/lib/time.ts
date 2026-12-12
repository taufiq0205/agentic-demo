// Kuala Lumpur is UTC+8 all year (no daylight saving), so a fixed offset is exact.
const KL_OFFSET_MS = 8 * 60 * 60 * 1000;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function parseIso(iso: string): number {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new RangeError(`Invalid time: ${iso}`);
  return ms;
}

/** `datetime-local` value in Kuala Lumpur time ("2026-12-12T09:30") to an ISO UTC string. */
export function klToUtc(local: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?$/.test(local)) {
    throw new RangeError(`Invalid local time: ${local}`);
  }
  const utc = new Date(parseIso(`${local}+08:00`)).toISOString();
  // Date.parse rolls impossible dates over (30 Feb becomes 2 Mar), so check the round trip.
  if (utcToKlInput(utc) !== local.slice(0, 16)) throw new RangeError(`Invalid local time: ${local}`);
  return utc;
}

/** ISO UTC string to a `datetime-local` value in Kuala Lumpur time. */
export function utcToKlInput(iso: string): string {
  return new Date(parseIso(iso) + KL_OFFSET_MS).toISOString().slice(0, 16);
}

/** Calendar pieces of an ISO UTC time in Kuala Lumpur time, for date tiles and labels. */
export function klParts(iso: string) {
  const kl = new Date(parseIso(iso) + KL_OFFSET_MS);
  const hh = String(kl.getUTCHours()).padStart(2, "0");
  const mi = String(kl.getUTCMinutes()).padStart(2, "0");
  return {
    weekday: WEEKDAYS[kl.getUTCDay()],
    day: kl.getUTCDate(),
    month: MONTHS[kl.getUTCMonth()],
    year: kl.getUTCFullYear(),
    time: `${hh}:${mi}`,
  };
}

/** ISO UTC string to `DD Mon YYYY, HH24:MI` in Kuala Lumpur time. */
export function formatKl(iso: string): string {
  const { day, month, year, time } = klParts(iso);
  return `${String(day).padStart(2, "0")} ${month} ${year}, ${time}`;
}

/** "Xd Xh Xm" until the start, or "Started" from the start time on. Display only. */
export function formatCountdown(startsAtIso: string, nowMs: number = Date.now()): string {
  const remainingMs = parseIso(startsAtIso) - nowMs;
  if (remainingMs <= 0) return "Started";
  // Round up so the last partial minute shows "0d 0h 1m", never "0m" before the start.
  const totalMinutes = Math.ceil(remainingMs / 60_000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  return `${days}d ${hours}h ${minutes}m`;
}

/** True from the start time on. Kept here so pages avoid calling Date.now during render. */
export function hasStarted(startsAtIso: string, nowMs: number = Date.now()): boolean {
  return parseIso(startsAtIso) <= nowMs;
}
