// GET  /api/admin/events -> private booking pages with how many spots are booked
// POST /api/admin/events -> create one (see lib/events-input.js for the fields)
import { json, fail, body, requireAdmin } from "../../../../lib/http.js";
import { eventInput, eventOut } from "../../../../lib/events-input.js";

export async function onRequestGet({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const { results } = await env.DB.prepare(`SELECT e.*, (SELECT COUNT(*) FROM bookings b WHERE b.event_id = e.id AND b.status != 'cancelled') AS booked
    FROM events e ORDER BY e.starts_at DESC`).all();
  return json({ events: results.map(eventOut) });
}

export async function onRequestPost({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const v = eventInput(await body(request));
  if (v.error) return fail(v.error);
  const taken = await env.DB.prepare("SELECT 1 FROM events WHERE slug = ?").bind(v.slug).first();
  if (taken) return fail("That link name is already used. Choose another.", 409);
  const r = await env.DB.prepare(`INSERT INTO events (slug, title, kind, location, description, starts_at, ends_at, slot_min, gap_min, capacity_per_slot, price_cents, pad_before_min, pad_after_min, needs_unit, active, series, pair_price_cents)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(v.slug, v.title, v.kind, v.location, v.description, v.starts_at, v.ends_at, v.slot_min, v.gap_min, v.capacity_per_slot, v.price_cents, v.pad_before_min, v.pad_after_min, v.needs_unit, v.active, v.series, v.pair_price_cents).run();
  return json({ ok: true, id: r.meta.last_row_id, slug: v.slug });
}
