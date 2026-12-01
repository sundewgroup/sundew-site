// Reads what is already on the calendar for a day and works out open times.
import { localToUtc, addMinutes } from "./time.js";
import { busyIntervals, serviceSlots, eventSlots } from "./slots.js";

// Everything that could clash with an appointment on this local date (with a day's margin for travel).
export async function busyFor(db, dateStr) {
  const from = addMinutes(localToUtc(dateStr, 0), -24 * 60).toISOString();
  const to = addMinutes(localToUtc(dateStr, 24 * 60), 24 * 60).toISOString();
  const [b, bl, ev] = await db.batch([
    db.prepare("SELECT block_start, block_end, status FROM bookings WHERE status != 'cancelled' AND event_id IS NULL AND block_end > ? AND block_start < ?").bind(from, to),
    db.prepare("SELECT starts_at, ends_at FROM blocks WHERE ends_at > ? AND starts_at < ?").bind(from, to),
    db.prepare("SELECT starts_at, ends_at, pad_before_min, pad_after_min FROM events WHERE active = 1 AND ends_at > ? AND starts_at < ?").bind(from, to),
  ]);
  return busyIntervals({ bookings: b.results, blocks: bl.results, events: ev.results });
}

export async function openServiceSlots(db, service, dateStr, now = new Date()) {
  const { results: hours } = await db.prepare("SELECT weekday, start_min, end_min FROM hours").all();
  return serviceSlots(dateStr, service, hours, await busyFor(db, dateStr), { now });
}

export async function openEventSlots(db, event, now = new Date()) {
  const { results } = await db.prepare("SELECT starts_at, ends_at, status FROM bookings WHERE event_id = ? AND status != 'cancelled'").bind(event.id).all();
  return eventSlots(event, results, { now });
}
