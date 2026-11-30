// POST /api/card/confirm { setupIntent } -> records the saved card on the client's account
import { json, fail, body, requireClient } from "../../../lib/http.js";
import { stripe } from "../../../lib/stripe.js";

export async function onRequestPost({ request, env }) {
  const { client, error } = await requireClient(request, env);
  if (error) return error;
  const { setupIntent } = await body(request);
  if (!setupIntent) return fail("Missing card details.");
  try {
    const s = stripe(env);
    const si = await s.getSetupIntent(setupIntent);
    if (si.status !== "succeeded" || si.customer !== client.stripe_customer) return fail("The card wasn't saved. Please try again.");
    const pm = await s.getPaymentMethod(si.payment_method);
    await s.setDefaultPaymentMethod(client.stripe_customer, pm.id);
    await env.DB.prepare("UPDATE clients SET payment_method = ?, card_brand = ?, card_last4 = ? WHERE id = ?")
      .bind(pm.id, pm.card?.brand || pm.type, pm.card?.last4 || "", client.id).run();
    return json({ card: { brand: pm.card?.brand || pm.type, last4: pm.card?.last4 || "" } });
  } catch (e) {
    return fail(e.message, 502);
  }
}
