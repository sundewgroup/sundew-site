// POST /api/admin/bookings/:id/fee { amount, reason: "no_show" | "late_cancel" }
// Charges a no-show or late-cancellation fee to the client's saved card (default $40, per the Terms).
import { json, fail, body, requireAdmin } from "../../../../../lib/http.js";
import { stripe } from "../../../../../lib/stripe.js";
import { cents } from "../../../../../lib/admin.js";

export async function onRequestPost({ params, request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const db = env.DB, b = await body(request);
  const bk = await db.prepare(`SELECT b.*, c.stripe_customer, c.payment_method FROM bookings b JOIN clients c ON c.id = b.client_id WHERE b.id = ?`).bind(params.id).first();
  if (!bk) return fail("Appointment not found.", 404);
  if (bk.paid_cents) return fail("A charge was already made for this appointment.");
  if (bk.status === "completed") return fail("This appointment is already completed.");
  const amount = b.amount === undefined || b.amount === "" ? 4000 : cents(b.amount);
  if (!amount || amount < 50) return fail("Enter an amount of at least $0.50.");
  if (!bk.stripe_customer || !bk.payment_method) return fail("This client has no saved card.", 409);
  const noShow = b.reason !== "late_cancel";
  try {
    const r = await stripe(env).charge(bk.stripe_customer, bk.payment_method, amount, noShow ? "Sundew: missed appointment fee" : "Sundew: late cancellation fee", `booking-${bk.id}-fee-${amount}`);
    if (r.status !== "succeeded") return fail(`The card was not charged (status: ${r.status}).`, 402);
    await db.prepare("UPDATE bookings SET status = ?, paid_cents = ?, payment_intent = ? WHERE id = ?").bind(noShow ? "no_show" : "cancelled", amount, r.id, bk.id).run();
    return json({ ok: true, paid_cents: amount });
  } catch (e) {
    return fail(`The card was declined or couldn't be charged: ${e.message}`, 402);
  }
}
