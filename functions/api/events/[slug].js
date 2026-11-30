// GET /api/events/kappa-dec-4 -> event details and its open slots (for a private booking page)
import { json, fail } from "../../../lib/http.js";
import { openEventSlots } from "../../../lib/calendar.js";

export async function onRequestGet({ params, env }) {
  const e = await env.DB.prepare("SELECT * FROM events WHERE slug = ? AND active = 1").bind(params.slug).first();
  if (!e) return fail("This booking page isn't available.", 404);
  const slots = await openEventSlots(env.DB, e);
  return json({
    event: { slug: e.slug, title: e.title, kind: e.kind, location: e.location, description: e.description,
      starts_at: e.starts_at, ends_at: e.ends_at, slot_min: e.slot_min, price_cents: e.price_cents, needs_unit: !!e.needs_unit },
    slots: slots.map(s => ({ start: s.start.toISOString(), open: s.open })),
  });
}
