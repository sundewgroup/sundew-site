// Public appointment types for the booking page.
import { json } from "../../lib/http.js";

export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare(
    "SELECT id, name, description, duration_min, price_cents, needs_address, min_guests, max_guests FROM services WHERE active = 1 AND public = 1 ORDER BY sort, name"
  ).all();
  return json({ services: results });
}
