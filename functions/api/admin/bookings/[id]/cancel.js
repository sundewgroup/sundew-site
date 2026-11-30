// POST /api/admin/bookings/:id/cancel -> Sundew cancels an appointment (no fee).
import { json, fail, requireAdmin } from "../../../../../lib/http.js";

export async function onRequestPost({ params, request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const r = await env.DB.prepare("UPDATE bookings SET status = 'cancelled', notes = COALESCE(notes,'') || ? WHERE id = ? AND status = 'booked'")
    .bind("\n[Cancelled by Sundew]", params.id).run();
  if (!r.meta.changes) return fail("Only booked appointments can be cancelled.");
  return json({ ok: true });
}
