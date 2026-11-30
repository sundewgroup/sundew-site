// GET /api/slots?service=signature&date=2026-12-03  -> open start times that day
import { json, fail } from "../../lib/http.js";
import { openServiceSlots } from "../../lib/calendar.js";

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const id = u.searchParams.get("service"), date = u.searchParams.get("date");
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return fail("Choose a service and a date.");
  const service = await env.DB.prepare("SELECT * FROM services WHERE id = ? AND active = 1 AND public = 1").bind(id).first();
  if (!service) return fail("That service isn't available.", 404);
  const slots = await openServiceSlots(env.DB, service, date);
  return json({ slots: slots.map(s => s.start.toISOString()) });
}
