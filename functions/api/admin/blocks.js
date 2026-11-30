// POST   /api/admin/blocks { date, start, end, endDate?, note } -> time off (no public bookings then)
// DELETE /api/admin/blocks?id=3
import { json, fail, body, requireAdmin } from "../../../lib/http.js";
import { localIso, text } from "../../../lib/admin.js";

export async function onRequestPost({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const b = await body(request);
  const s = localIso(b.date, b.start || "00:00"), e = localIso(b.endDate || b.date, b.end || "24:00");
  if (!s || !e || e <= s) return fail("Choose when the time off starts and ends.");
  const r = await env.DB.prepare("INSERT INTO blocks (starts_at, ends_at, note) VALUES (?, ?, ?)").bind(s, e, text(b.note, 200) || null).run();
  return json({ ok: true, id: r.meta.last_row_id });
}

export async function onRequestDelete({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const id = new URL(request.url).searchParams.get("id");
  await env.DB.prepare("DELETE FROM blocks WHERE id = ?").bind(id).run();
  return json({ ok: true });
}
