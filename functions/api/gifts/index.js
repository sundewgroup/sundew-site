// POST /api/gifts { amount (dollars), buyerName, buyerEmail, toName, toEmail, message } -> { url } of a Stripe payment page.
import { json, fail, body } from "../../../lib/http.js";
import { stripe } from "../../../lib/stripe.js";
import { siteOf } from "../../../lib/notify.js";

const email = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

export async function onRequestPost({ request, env }) {
  const b = await body(request);
  const dollars = Math.round(Number(b.amount));
  if (!(dollars >= 25 && dollars <= 2000)) return fail("Choose an amount between $25 and $2,000.");
  const buyerEmail = String(b.buyerEmail || "").trim().slice(0, 200);
  if (!email(buyerEmail)) return fail("Please add your email so we can send the gift card.");
  const toEmail = String(b.toEmail || "").trim().slice(0, 200);
  if (toEmail && !email(toEmail)) return fail("Please check the recipient's email.");
  const g = { amount_cents: dollars * 100, buyer_name: String(b.buyerName || "").trim().slice(0, 100), buyer_email: buyerEmail,
    to_name: String(b.toName || "").trim().slice(0, 100), to_email: toEmail, message: String(b.message || "").trim().slice(0, 300) };
  const site = siteOf(request, env);
  let s;
  try {
    s = await stripe(env).createCheckout({
      mode: "payment", customer_email: buyerEmail,
      line_items: { 0: { quantity: 1, price_data: { currency: "usd", unit_amount: g.amount_cents,
        product_data: { name: `Sundew gift card${g.to_name ? ` for ${g.to_name}` : ""}`, description: "A private airbrush tan, brought to your door in Dallas." } } } },
      success_url: `${site}/gift?session={CHECKOUT_SESSION_ID}`, cancel_url: `${site}/gift`,
      metadata: { kind: "gift_card" },
    });
  } catch (e) { return fail("Payments aren't available right now. Please text us at (972) 677-9076.", 502); }
  await env.DB.prepare(`INSERT INTO gift_cards (amount_cents, buyer_name, buyer_email, to_name, to_email, message, checkout_session) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(g.amount_cents, g.buyer_name, g.buyer_email, g.to_name || null, g.to_email || null, g.message || null, s.id).run();
  return json({ url: s.url });
}
