// GET /api/events/kappa-dec-4 -> event details and its open slots (for a private booking page)
// GET /api/events/cortland-residents -> a series link: every upcoming open evening that shares it
import { json, fail } from "../../../lib/http.js";
import { openEventSlots } from "../../../lib/calendar.js";

const pub = e => ({ slug: e.slug, title: e.title, kind: e.kind, location: e.location, description: e.description,
  starts_at: e.starts_at, ends_at: e.ends_at, slot_min: e.slot_min, price_cents: e.price_cents,
  pair_price_cents: e.pair_price_cents ?? null, needs_unit: !!e.needs_unit });
const pubSlots = slots => slots.map(s => ({ start: s.start.toISOString(), open: s.open, pairOpen: !!s.pairOpen }));

export async function onRequestGet({ params, env }) {
  const db = env.DB;
  const e = await db.prepare("SELECT * FROM events WHERE slug = ? AND active = 1").bind(params.slug).first();
  if (e) return json({ event: pub(e), slots: pubSlots(await openEventSlots(db, e)) });

  const any = await db.prepare("SELECT * FROM events WHERE series = ? ORDER BY starts_at DESC LIMIT 1").bind(params.slug).first();
  if (!any) return fail("This booking page isn't available.", 404);
  const { results } = await db.prepare("SELECT * FROM events WHERE series = ? AND active = 1 AND ends_at > ? ORDER BY starts_at")
    .bind(params.slug, new Date().toISOString()).all();
  const evenings = [];
  for (const ev of results) {
    const slots = pubSlots(await openEventSlots(db, ev));
    if (slots.some(s => s.open)) evenings.push({ ...pub(ev), slots });
  }
  return json({ series: { slug: params.slug, title: any.title, location: any.location, description: any.description,
    price_cents: any.price_cents, pair_price_cents: any.pair_price_cents ?? null }, events: evenings });
}
