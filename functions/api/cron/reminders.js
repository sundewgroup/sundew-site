// GET /api/cron/reminders -> emails a reminder for each appointment starting in the next 24 hours
// (but more than 2 hours away) that hasn't had one. Safe to call any time: each appointment is reminded once.
// Called every 30 minutes by .github/workflows/reminders.yml.
import { json } from "../../../lib/http.js";
import { notify, siteOf } from "../../../lib/notify.js";

export async function onRequestGet({ request, env }) {
  const now = Date.now();
  const { results } = await env.DB.prepare(`SELECT id FROM bookings WHERE status = 'booked' AND reminder_sent_at IS NULL
    AND starts_at > ? AND starts_at <= ? ORDER BY starts_at LIMIT 40`)
    .bind(new Date(now + 2 * 36e5).toISOString(), new Date(now + 24 * 36e5).toISOString()).all();
  let sent = 0;
  for (const { id } of results) {
    // Claim it first so two overlapping runs can't both send.
    const claim = await env.DB.prepare("UPDATE bookings SET reminder_sent_at = ? WHERE id = ? AND reminder_sent_at IS NULL").bind(new Date().toISOString(), id).run();
    if (!claim.meta.changes) continue;
    if (await notify(env, id, "reminder", siteOf(request, env))) sent++;
    else await env.DB.prepare("UPDATE bookings SET reminder_sent_at = NULL WHERE id = ?").bind(id).run();
  }
  return json({ ok: true, due: results.length, sent });
}
