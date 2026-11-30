// Time helpers. All times are stored in UTC (ISO strings); the business runs on Dallas time.

export const TZ = "America/Chicago";

// Offset in minutes between UTC and the time zone at a given UTC instant (e.g. -360 for CST).
export function tzOffsetMinutes(date, tz = TZ) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(date).reduce((o, p) => (o[p.type] = p.value, o), {});
  const asUTC = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return Math.round((asUTC - date.getTime()) / 60000);
}

// "2026-12-03" + 540 (minutes after local midnight) -> Date in UTC, honouring daylight saving.
export function localToUtc(dateStr, minutes, tz = TZ) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, 0, minutes));
  let off = tzOffsetMinutes(guess, tz);
  let t = new Date(guess.getTime() - off * 60000);
  const off2 = tzOffsetMinutes(t, tz);
  if (off2 !== off) t = new Date(guess.getTime() - off2 * 60000);
  return t;
}

// Local calendar date ("YYYY-MM-DD") and weekday (0 = Sunday) of a UTC instant.
export function localDate(date, tz = TZ) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  return p;
}
export function weekdayOf(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addMinutes(date, min) { return new Date(date.getTime() + min * 60000); }
export function iso(date) { return date.toISOString(); }

export function formatLocal(date, tz = TZ) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date);
}
export function formatTime(date, tz = TZ) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(date);
}
