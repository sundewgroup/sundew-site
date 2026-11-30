// POST /api/card -> starts saving a card with Stripe (returns a client secret for the card form)
import { json, fail, requireClient } from "../../../lib/http.js";
import { stripe } from "../../../lib/stripe.js";

export async function onRequestPost({ request, env }) {
  const { client, error } = await requireClient(request, env);
  if (error) return error;
  try {
    const s = stripe(env);
    const newCustomer = async () => {
      const id = (await s.createCustomer(client.email, client.name || undefined, client.uid)).id;
      await env.DB.prepare("UPDATE clients SET stripe_customer = ? WHERE id = ?").bind(id, client.id).run();
      return id;
    };
    let customer = client.stripe_customer || await newCustomer();
    let si;
    try { si = await s.createSetupIntent(customer); }
    catch (e) {
      // The saved customer belongs to a different Stripe account (e.g. after switching keys): start fresh.
      if (!/no such customer/i.test(e.message)) throw e;
      await env.DB.prepare("UPDATE clients SET payment_method = NULL, card_brand = NULL, card_last4 = NULL WHERE id = ?").bind(client.id).run();
      si = await s.createSetupIntent(await newCustomer());
    }
    return json({ clientSecret: si.client_secret });
  } catch (e) {
    return fail(e.message, 502);
  }
}
