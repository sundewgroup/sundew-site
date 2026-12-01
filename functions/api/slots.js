// GET /api/slots?service=signature&date=2026-12-03  -> open start times that day
import { json, fail } from "../../lib/http.js";
import { openServiceSlots } from "../../lib/calendar.js";
import { forGuests } from "../../lib/schema.js";

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const id = u.searchParams.get("service"), date = u.searchParams.get("date");
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return fail("Choose a service and a date.");
  const service = await env.DB.prepare("SELECT * FROM services WHERE id = ? AND active = 1 AND public = 1").bind(id).first();
  if (!service) return fail("That service isn't available.", 404);
  const guests = Number(u.searchParams.get("guests") || service.min_guests || 1);
  if (guests < (service.min_guests || 1) || guests > (service.max_guests || 1)) return fail(`This booking is for ${service.min_guests} to ${service.max_guests} guests.`);
  const slots = await openServiceSlots(env.DB, forGuests(service, guests), date);
  return json({ slots: slots.map(s => s.start.toISOString()) });
}
