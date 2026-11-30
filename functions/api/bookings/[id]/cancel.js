// POST /api/bookings/:id/cancel -> the client cancels their own appointment.
// Cancelling less than 12 hours ahead is allowed but marked late, so the $40 fee can be applied (see Terms).
import { json, fail, requireClient } from "../../../../lib/http.js";
import { notify, siteOf, later } from "../../../../lib/notify.js";

export async function onRequestPost(ctx) {
  const { params, request, env } = ctx;
  const { client, error } = await requireClient(request, env);
  if (error) return error;
  const b = await env.DB.prepare("SELECT * FROM bookings WHERE id = ? AND client_id = ?").bind(params.id, client.id).first();
  if (!b) return fail("Appointment not found.", 404);
  if (b.status !== "booked") return fail("This appointment can't be cancelled.");
  const hoursAhead = (new Date(b.starts_at) - Date.now()) / 36e5;
  if (hoursAhead < 0) return fail("This appointment has already started.");
  const late = hoursAhead < 12;
  await env.DB.prepare("UPDATE bookings SET status = 'cancelled', notes = COALESCE(notes,'') || ? WHERE id = ?")
    .bind(late ? "\n[Cancelled inside 12 hours]" : "\n[Cancelled by client]", b.id).run();
  await later(ctx, notify(env, b.id, "cancelled", siteOf(request, env), { late }));
  return json({ ok: true, late });
}
