// POST /api/card -> starts saving a card with Stripe (returns a client secret for the card form)
import { json, fail, requireClient } from "../../../lib/http.js";
import { stripe } from "../../../lib/stripe.js";

export async function onRequestPost({ request, env }) {
  const { client, error } = await requireClient(request, env);
  if (error) return error;
  try {
    const s = stripe(env);
    let customer = client.stripe_customer;
    if (!customer) {
      customer = (await s.createCustomer(client.email, client.name || undefined, client.uid)).id;
      await env.DB.prepare("UPDATE clients SET stripe_customer = ? WHERE id = ?").bind(customer, client.id).run();
    }
    const si = await s.createSetupIntent(customer);
    return json({ clientSecret: si.client_secret });
  } catch (e) {
    return fail(e.message, 502);
  }
}
