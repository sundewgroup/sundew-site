// Checks the admin form for a private booking page (sorority day, apartment building, other event).
import { localIso, validDate, hm, int, cents, text, slugify } from "./admin.js";
import { localDate, TZ } from "./time.js";

const KINDS = ["sorority", "residence", "event"];

export function eventInput(b) {
  const title = text(b.title, 120);
  if (!title) return { error: "Give the page a name." };
  if (!validDate(b.date)) return { error: "Choose a date." };
  const s = hm(b.start), e = hm(b.end);
  if (s === null || e === null || e <= s) return { error: "Choose a start and end time (end after start)." };
  const slot_min = int(b.slot_min, 5, 240, null);
  if (!slot_min) return { error: "Choose how long each spot is." };
  if (s + slot_min > e) return { error: "The time window is shorter than one spot." };
  const price_cents = cents(b.price);
  if (price_cents === null) return { error: "Enter a price." };
  const slug = slugify(b.slug || title);
  if (!slug) return { error: "Choose a link name (letters and numbers)." };
  return {
    slug, title,
    kind: KINDS.includes(b.kind) ? b.kind : "event",
    location: text(b.location, 200) || null,
    description: text(b.description, 1000) || null,
    starts_at: localIso(b.date, b.start), ends_at: localIso(b.date, b.end),
    slot_min, gap_min: int(b.gap_min, 0, 120, 0),
    capacity_per_slot: int(b.capacity_per_slot, 1, 20, 1),
    price_cents,
    pad_before_min: int(b.pad_before_min, 0, 240, 30),
    pad_after_min: int(b.pad_after_min, 0, 240, 30),
    needs_unit: b.needs_unit ? 1 : 0,
    series: slugify(b.series || "") || null,
    pair_price_cents: b.pair_price === "" || b.pair_price == null ? null : cents(b.pair_price),
    active: b.active === false ? 0 : 1,
  };
}

const hhmm = iso => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

// Event row -> what the admin form needs (local date and times).
export function eventOut(e) {
  return { ...e, needs_unit: !!e.needs_unit, active: !!e.active, date: localDate(new Date(e.starts_at)), start: hhmm(e.starts_at), end: hhmm(e.ends_at), price: e.price_cents / 100, pair_price: e.pair_price_cents == null ? "" : e.pair_price_cents / 100, series: e.series || "" };
}
