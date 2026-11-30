import test from "node:test";
import assert from "node:assert/strict";
import { localToUtc, tzOffsetMinutes } from "../lib/time.js";
import { busyIntervals, serviceSlots, eventSlots } from "../lib/slots.js";

const now = new Date("2026-11-01T00:00:00Z");
const hours = [{ weekday: 4, start_min: 9 * 60, end_min: 17 * 60 }]; // Thursdays 9-5
const home = { duration_min: 60, pad_before_min: 30, pad_after_min: 30 };
const D = "2026-12-03"; // a Thursday

test("Dallas time conversion handles standard and daylight time", () => {
  assert.equal(localToUtc("2026-12-03", 9 * 60).toISOString(), "2026-12-03T15:00:00.000Z");
  assert.equal(localToUtc("2026-07-02", 9 * 60).toISOString(), "2026-07-02T14:00:00.000Z");
  assert.equal(tzOffsetMinutes(new Date("2026-12-03T15:00:00Z")), -360);
});

test("an empty Thursday offers 9:00 to 4:00 starts every 15 minutes", () => {
  const s = serviceSlots(D, home, hours, [], { now });
  assert.equal(s.length, 29);
  assert.equal(s[0].start.toISOString(), "2026-12-03T15:00:00.000Z");
  assert.equal(s.at(-1).start.toISOString(), "2026-12-03T22:00:00.000Z");
});

test("travel time keeps other home visits away from a booking", () => {
  // booked 11:00-12:00 local, blocks 10:30-12:30 local
  const booked = { block_start: localToUtc(D, 630).toISOString(), block_end: localToUtc(D, 750).toISOString(), status: "booked" };
  const s = serviceSlots(D, home, hours, busyIntervals({ bookings: [booked] }), { now }).map(x => x.start.toISOString());
  // a new visit 9:00-10:00 needs 8:30-10:30: fine. 9:15 would need until 10:45: clashes.
  assert.ok(s.includes(localToUtc(D, 540).toISOString()));
  assert.ok(!s.includes(localToUtc(D, 555).toISOString()));
  // first allowed after: start 13:00 (needs 12:30-14:30)
  assert.ok(!s.includes(localToUtc(D, 765).toISOString()));
  assert.ok(s.includes(localToUtc(D, 780).toISOString()));
});

test("cancelled bookings free the time", () => {
  const booked = { block_start: localToUtc(D, 630).toISOString(), block_end: localToUtc(D, 750).toISOString(), status: "cancelled" };
  assert.equal(serviceSlots(D, home, hours, busyIntervals({ bookings: [booked] }), { now }).length, 29);
});

test("a sorority day blocks home visits around it, including travel", () => {
  const ev = { starts_at: localToUtc(D, 13 * 60).toISOString(), ends_at: localToUtc(D, 15 * 60).toISOString(), pad_before_min: 30, pad_after_min: 30 };
  const s = serviceSlots(D, home, hours, busyIntervals({ events: [ev] }), { now }).map(x => x.start.toISOString());
  assert.ok(s.includes(localToUtc(D, 660).toISOString()));   // 11:00-12:00 (+30 => 12:30) ok
  assert.ok(!s.includes(localToUtc(D, 675).toISOString()));  // 11:15 => 12:45 clashes with 12:30 setup
  assert.ok(s.includes(localToUtc(D, 960).toISOString()));   // 16:00 (from 15:30) ok
});

test("minimum notice hides times too soon", () => {
  const s = serviceSlots(D, home, hours, [], { now: new Date("2026-12-03T05:00:00Z"), minNoticeMin: 720 });
  assert.equal(s[0].start.toISOString(), "2026-12-03T17:00:00.000Z"); // 11:00 local
});

test("event slots: 15-minute slots, full slots close", () => {
  const ev = { starts_at: localToUtc(D, 18 * 60).toISOString(), ends_at: localToUtc(D, 19 * 60).toISOString(), slot_min: 15, gap_min: 0, capacity_per_slot: 1 };
  const taken = [{ starts_at: localToUtc(D, 18 * 60 + 15).toISOString(), status: "booked" }];
  const s = eventSlots(ev, taken, { now });
  assert.equal(s.length, 4);
  assert.deepEqual(s.map(x => x.open), [true, false, true, true]);
});

test("event slots with a gap between residents", () => {
  const ev = { starts_at: localToUtc(D, 17 * 60).toISOString(), ends_at: localToUtc(D, 21 * 60).toISOString(), slot_min: 25, gap_min: 5, capacity_per_slot: 1 };
  assert.equal(eventSlots(ev, [], { now }).length, 8);
});
