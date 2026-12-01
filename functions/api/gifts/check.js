// GET /api/gifts/check?code=GLOW-XXXX-XXXX -> remaining balance, for the booking page.
import { json, fail } from "../../../lib/http.js";
import { findCard } from "../../../lib/gifts.js";

export async function onRequestGet({ request, env }) {
  const g = await findCard(env.DB, new URL(request.url).searchParams.get("code"));
  if (!g || g.balance_cents <= 0) return fail("That gift card code isn't valid or has no balance left.", 404);
  return json({ code: g.code, balance_cents: g.balance_cents });
}
