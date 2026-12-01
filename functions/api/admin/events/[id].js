// PUT /api/admin/events/:id -> update a private booking page; DELETE removes one with no bookings
import { json, fail, body, requireAdmin } from "../../../../lib/http.js";
import { eventInput } from "../../../../lib/events-input.js";

export async function onRequestPut({ params, request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const cur = await env.DB.prepare("SELECT * FROM events WHERE id = ?").bind(params.id).first();
  if (!cur) return fail("Not found.", 404);
  const v = eventInput(await body(request));
  if (v.error) return fail(v.error);
  const clash = await env.DB.prepare("SELECT 1 FROM events WHERE slug = ? AND id != ?").bind(v.slug, cur.id).first();
  if (clash) return fail("That link name is already used. Choose another.", 409);
  await env.DB.prepare(`UPDATE events SET slug=?, title=?, kind=?, location=?, description=?, starts_at=?, ends_at=?, slot_min=?, gap_min=?, capacity_per_slot=?, price_cents=?, pad_before_min=?, pad_after_min=?, needs_unit=?, active=?, series=?, pair_price_cents=? WHERE id=?`)
    .bind(v.slug, v.title, v.kind, v.location, v.description, v.starts_at, v.ends_at, v.slot_min, v.gap_min, v.capacity_per_slot, v.price_cents, v.pad_before_min, v.pad_after_min, v.needs_unit, v.active, v.series, v.pair_price_cents, cur.id).run();
  return json({ ok: true, slug: v.slug });
}

export async function onRequestDelete({ params, request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const used = await env.DB.prepare("SELECT 1 FROM bookings WHERE event_id = ?").bind(params.id).first();
  if (used) return fail("This page has bookings. Turn it off instead.", 409);
  await env.DB.prepare("DELETE FROM events WHERE id = ?").bind(params.id).run();
  return json({ ok: true });
}
