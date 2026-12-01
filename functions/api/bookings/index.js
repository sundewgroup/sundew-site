// POST /api/bookings -> books an appointment for the signed-in client.
// Body for a home visit:   { service: "signature", start: ISO, address, notes }
// Body for a private event: { event: "kappa-dec-4", start: ISO, unit, notes }
import { json, fail, body, requireClient } from "../../../lib/http.js";
import { openServiceSlots, openEventSlots } from "../../../lib/calendar.js";
import { localDate, addMinutes } from "../../../lib/time.js";
import { notify, siteOf, later } from "../../../lib/notify.js";
import { forGuests } from "../../../lib/schema.js";
import { findCard } from "../../../lib/gifts.js";

export async function onRequestPost(ctx) {
  const { request, env } = ctx;
  const { client, error } = await requireClient(request, env);
  if (error) return error;
  if (!client.name || !client.phone) return fail("Please add your name and mobile number first.", 409);
  if (!client.payment_method) return fail("Please save a card before booking. Nothing is charged until after your appointment.", 409);

  const b = await body(request);
  const start = new Date(b.start || "");
  if (isNaN(start)) return fail("Choose a time.");
  const notes = String(b.notes || "").slice(0, 1000);
  const db = env.DB;
  let gift = null;
  if (b.giftCode) {
    gift = await findCard(db, b.giftCode);
    if (!gift || gift.balance_cents <= 0) return fail("That gift card code isn't valid or has no balance left.");
  }

  if (b.service) {
    const base = await db.prepare("SELECT * FROM services WHERE id = ? AND active = 1 AND public = 1").bind(b.service).first();
    if (!base) return fail("That service isn't available.", 404);
    const group = (base.max_guests || 1) > 1;
    const guests = group ? Math.round(Number(b.guests)) : 1;
    if (group && !(guests >= base.min_guests && guests <= base.max_guests)) return fail(`This booking is for ${base.min_guests} to ${base.max_guests} guests.`);
    const service = forGuests(base, guests);
    const fullNotes = [group && `Party of ${guests}.`, gift && `Gift card ${gift.code}.`, notes].filter(Boolean).join(" ");
    const address = String(b.address || "").trim().slice(0, 300);
    if (service.needs_address && address.length < 6) return fail("Please add the address for your appointment.");
    const slot = (await openServiceSlots(db, service, localDate(start))).find(s => s.start.getTime() === start.getTime());
    if (!slot) return fail("Sorry, that time was just taken. Please choose another.", 409);
    // Insert only if nothing overlapping has been booked in the meantime.
    const r = await db.prepare(`INSERT INTO bookings (client_id, service_id, starts_at, ends_at, block_start, block_end, address, notes, price_cents, guests, gift_code)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (
        SELECT 1 FROM bookings WHERE status != 'cancelled' AND event_id IS NULL AND block_start < ? AND block_end > ?)`)
      .bind(client.id, service.id, slot.start.toISOString(), slot.end.toISOString(), slot.blockStart.toISOString(), slot.blockEnd.toISOString(),
        address, fullNotes, service.price_cents, guests, gift ? gift.code : null, slot.blockEnd.toISOString(), slot.blockStart.toISOString()).run();
    if (!r.meta.changes) return fail("Sorry, that time was just taken. Please choose another.", 409);
    await later(ctx, notify(env, r.meta.last_row_id, "confirmation", siteOf(request, env)));
    return json({ ok: true, id: r.meta.last_row_id });
  }

  if (b.event) {
    const e = await db.prepare("SELECT * FROM events WHERE slug = ? AND active = 1").bind(b.event).first();
    if (!e) return fail("This booking page isn't available.", 404);
    const unit = String(b.unit || "").trim().slice(0, 40);
    if (e.needs_unit && !unit) return fail("Please add your apartment number.");
    const slot = (await openEventSlots(db, e)).find(s => s.start.getTime() === start.getTime() && s.open);
    if (!slot) return fail("Sorry, that time was just taken. Please choose another.", 409);
    const r = await db.prepare(`INSERT INTO bookings (client_id, event_id, starts_at, ends_at, block_start, block_end, address, notes, price_cents)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE (
        SELECT COUNT(*) FROM bookings WHERE event_id = ? AND starts_at = ? AND status != 'cancelled') < ?`)
      .bind(client.id, e.id, slot.start.toISOString(), slot.end.toISOString(), slot.start.toISOString(), slot.end.toISOString(),
        [e.location, unit && "Unit " + unit].filter(Boolean).join(", "), notes, e.price_cents,
        e.id, slot.start.toISOString(), e.capacity_per_slot).run();
    if (!r.meta.changes) return fail("Sorry, that time was just taken. Please choose another.", 409);
    await later(ctx, notify(env, r.meta.last_row_id, "confirmation", siteOf(request, env)));
    return json({ ok: true, id: r.meta.last_row_id });
  }

  return fail("Choose what you're booking.");
}
