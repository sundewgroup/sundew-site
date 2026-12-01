// Which appointment times are open. Pure functions: no database, easy to test.
import { localToUtc, weekdayOf, addMinutes } from "./time.js";

const overlaps = (a0, a1, b0, b1) => a0 < b1 && b0 < a1;

// Everything already on the calendar, as [start, end) Date pairs that block other bookings.
// bookings: { block_start, block_end, status }   (block_* include travel time)
// blocks:   { starts_at, ends_at }                (time off)
// events:   { starts_at, ends_at, pad_before_min, pad_after_min }  (a whole event window is reserved)
export function busyIntervals({ bookings = [], blocks = [], events = [] }) {
  const out = [];
  for (const b of bookings) if (b.status !== "cancelled") out.push([new Date(b.block_start), new Date(b.block_end)]);
  for (const b of blocks) out.push([new Date(b.starts_at), new Date(b.ends_at)]);
  for (const e of events) out.push([addMinutes(new Date(e.starts_at), -(e.pad_before_min || 0)), addMinutes(new Date(e.ends_at), e.pad_after_min || 0)]);
  return out;
}

// Open start times for a public service (one-off home visit, bridal) on one local date.
// service: { duration_min, pad_before_min, pad_after_min }
// hours:   [{ weekday, start_min, end_min }]  appointment start/end must fall inside these
// opts:    { step: 15, now: Date, minNoticeMin: 720 }
export function serviceSlots(dateStr, service, hours, busy, opts = {}) {
  const step = opts.step || 15;
  const now = opts.now || new Date();
  const minNotice = opts.minNoticeMin ?? 720;
  const earliest = addMinutes(now, minNotice);
  const wd = weekdayOf(dateStr);
  const out = [];
  for (const h of hours.filter(h => h.weekday === wd)) {
    for (let m = h.start_min; m + service.duration_min <= h.end_min; m += step) {
      const start = localToUtc(dateStr, m);
      const end = addMinutes(start, service.duration_min);
      if (start < earliest) continue;
      const b0 = addMinutes(start, -(service.pad_before_min || 0));
      const b1 = addMinutes(end, service.pad_after_min || 0);
      if (busy.some(([x0, x1]) => overlaps(b0, b1, x0, x1))) continue;
      out.push({ start, end, blockStart: b0, blockEnd: b1 });
    }
  }
  return out;
}

// Slots inside a private event (sorority day, apartment evening).
// event: { starts_at, ends_at, slot_min, gap_min, capacity_per_slot }
// taken: bookings for this event { starts_at, status }
export function eventSlots(event, taken, opts = {}) {
  const now = opts.now || new Date();
  const start = new Date(event.starts_at), end = new Date(event.ends_at);
  const len = event.slot_min, every = event.slot_min + (event.gap_min || 0);
  const cap = event.capacity_per_slot || 1;
  const live = taken.filter(t => t.status !== "cancelled").map(t => {
    const a = new Date(t.starts_at);
    return { a, b: t.ends_at ? new Date(t.ends_at) : addMinutes(a, len) };
  });
  const out = [];
  for (let s = start; addMinutes(s, len) <= end; s = addMinutes(s, every)) {
    // A booking fills every spot that starts inside it (a neighbor pair covers two spots).
    const used = live.filter(t => t.a <= s && s < t.b).length;
    const left = cap - used;
    out.push({ start: s, end: addMinutes(s, len), left: Math.max(0, left), open: left > 0 && s > now });
  }
  // Two neighbors back to back: this spot and the next one are both free.
  out.forEach((x, i) => { x.pairOpen = x.open && !!out[i + 1] && out[i + 1].open; });
  return out;
}
