// GET /api/admin/bookings?from=YYYY-MM-DD&days=30 -> appointments with client details, for the admin schedule
import { json, fail, requireAdmin } from "../../../../lib/http.js";
import { localToUtc, localDate } from "../../../../lib/time.js";
import { validDate, int } from "../../../../lib/admin.js";

export async function onRequestGet({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const url = new URL(request.url);
  const from = url.searchParams.get("from") || localDate(new Date());
  if (!validDate(from)) return fail("Bad date.");
  const days = int(url.searchParams.get("days"), 1, 366, 30);
  const start = localToUtc(from, 0), end = new Date(start.getTime() + days * 864e5);
  const { results } = await env.DB.prepare(`
    SELECT b.*, c.name AS client_name, c.email AS client_email, c.phone AS client_phone,
      c.card_brand, c.card_last4, (c.payment_method IS NOT NULL) AS has_card,
      COALESCE(s.name, e.title) AS title, e.slug AS event_slug,
      (SELECT shade FROM shades WHERE client_id = c.id ORDER BY id DESC LIMIT 1) AS last_shade,
      (SELECT shade FROM shades WHERE booking_id = b.id ORDER BY id DESC LIMIT 1) AS shade
    FROM bookings b JOIN clients c ON c.id = b.client_id
    LEFT JOIN services s ON s.id = b.service_id LEFT JOIN events e ON e.id = b.event_id
    WHERE b.starts_at >= ? AND b.starts_at < ? ORDER BY b.starts_at`).bind(start.toISOString(), end.toISOString()).all();
  return json({ from, days, bookings: results.map(b => ({ ...b, has_card: !!b.has_card, late_cancel: b.status === "cancelled" && /inside 12 hours/.test(b.notes || "") })) });
}
