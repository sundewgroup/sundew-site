// POST /api/admin/bookings/:id/complete { shade, shadeNotes, amount, charge }
// Records the client's shade, charges their saved card (unless charge is false) and marks the appointment completed.
import { json, fail, body, requireAdmin } from "../../../../../lib/http.js";
import { stripe } from "../../../../../lib/stripe.js";
import { cents, text } from "../../../../../lib/admin.js";
import { notify, siteOf, later } from "../../../../../lib/notify.js";
import { findCard } from "../../../../../lib/gifts.js";

export async function onRequestPost(ctx) {
  const { params, request, env } = ctx;
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const db = env.DB, b = await body(request);
  const bk = await db.prepare(`SELECT b.*, c.stripe_customer, c.payment_method, COALESCE(s.name, e.title) AS title
    FROM bookings b JOIN clients c ON c.id = b.client_id LEFT JOIN services s ON s.id = b.service_id LEFT JOIN events e ON e.id = b.event_id
    WHERE b.id = ?`).bind(params.id).first();
  if (!bk) return fail("Appointment not found.", 404);
  if (bk.status === "cancelled") return fail("This appointment was cancelled.");

  const shade = text(b.shade, 120);
  if (shade) {
    await db.prepare("DELETE FROM shades WHERE booking_id = ?").bind(bk.id).run();
    await db.prepare("INSERT INTO shades (client_id, booking_id, shade, notes) VALUES (?, ?, ?, ?)").bind(bk.client_id, bk.id, shade, text(b.shadeNotes, 500) || null).run();
  }

  let paid = bk.paid_cents, pi = bk.payment_intent, giftUsed = bk.gift_cents || 0;
  if (b.charge !== false && !bk.paid_cents) {
    const amount = b.amount === undefined || b.amount === "" ? bk.price_cents : cents(b.amount);
    if (!amount || amount < 50) return fail("Enter an amount of at least $0.50.");
    // A gift card on the booking pays first; the saved card covers the rest.
    const card = bk.gift_code ? await findCard(db, bk.gift_code) : null;
    giftUsed = card ? Math.min(card.balance_cents, amount) : 0;
    let rest = amount - giftUsed;
    if (rest > 0 && rest < 50 && card) { giftUsed = Math.max(0, giftUsed - (50 - rest)); rest = amount - giftUsed; }
    if (giftUsed) {
      const r = await db.prepare("UPDATE gift_cards SET balance_cents = balance_cents - ? WHERE id = ? AND balance_cents >= ?").bind(giftUsed, card.id, giftUsed).run();
      if (!r.meta.changes) return fail("The gift card balance changed. Please try again.", 409);
    }
    if (rest > 0) {
      const refund = () => giftUsed && db.prepare("UPDATE gift_cards SET balance_cents = balance_cents + ? WHERE id = ?").bind(giftUsed, card.id).run();
      if (!bk.stripe_customer || !bk.payment_method) { await refund(); return fail("This client has no saved card.", 409); }
      try {
        const r = await stripe(env).charge(bk.stripe_customer, bk.payment_method, rest, `Sundew: ${bk.title}`, `booking-${bk.id}-charge-${rest}`);
        if (r.status !== "succeeded") { await refund(); return fail(`The card was not charged (status: ${r.status}).`, 402); }
        pi = r.id;
      } catch (e) {
        await refund();
        return fail(`The card was declined or couldn't be charged: ${e.message}`, 402);
      }
    }
    paid = amount;
  }
  await db.prepare("UPDATE bookings SET status = 'completed', paid_cents = ?, payment_intent = ?, gift_cents = ? WHERE id = ?").bind(paid, pi, giftUsed, bk.id).run();
  // Thank-you email the first time an appointment is completed.
  if (bk.status !== "completed") await later(ctx, notify(env, bk.id, "thanks", siteOf(request, env), { shade: shade || null }));
  return json({ ok: true, paid_cents: paid, gift_cents: giftUsed });
}
