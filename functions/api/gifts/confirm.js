// GET /api/gifts/confirm?session=cs_... -> after Stripe payment: activates the card, emails the code once, returns it.
import { json, fail } from "../../../lib/http.js";
import { stripe } from "../../../lib/stripe.js";
import { siteOf, later } from "../../../lib/notify.js";
import { newCode, sendGiftEmails } from "../../../lib/gifts.js";

export async function onRequestGet(ctx) {
  const { request, env } = ctx;
  const id = new URL(request.url).searchParams.get("session") || "";
  const db = env.DB;
  let g = await db.prepare("SELECT * FROM gift_cards WHERE checkout_session = ?").bind(id).first();
  if (!g) return fail("We couldn't find that gift card.", 404);
  if (g.status !== "active") {
    const s = await stripe(env).getCheckout(id);
    if (s.payment_status !== "paid") return fail("The payment hasn't gone through yet. If you were charged, text us at (972) 677-9076.", 402);
    const code = newCode();
    const r = await db.prepare("UPDATE gift_cards SET status = 'active', code = ?, balance_cents = amount_cents WHERE id = ? AND status = 'pending'").bind(code, g.id).run();
    g = await db.prepare("SELECT * FROM gift_cards WHERE id = ?").bind(g.id).first();
    if (r.meta.changes) await later(ctx, sendGiftEmails(env, g, siteOf(request, env)).catch(() => {}));
  }
  return json({ code: g.code, amount_cents: g.amount_cents, to_name: g.to_name, to_email: g.to_email, buyer_email: g.buyer_email });
}
