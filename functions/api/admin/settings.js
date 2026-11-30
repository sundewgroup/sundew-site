// GET /api/admin/settings -> services, weekly hours and upcoming time off
// PUT /api/admin/settings { services: [...], hours: [{ weekday, start: "09:00", end: "19:00" }] }
import { json, fail, body, requireAdmin } from "../../../lib/http.js";
import { hm, int, cents, text } from "../../../lib/admin.js";

const fmt = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");

export async function onRequestGet({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const db = env.DB;
  const services = (await db.prepare("SELECT * FROM services ORDER BY sort, name").all()).results
    .map(s => ({ ...s, price: s.price_cents / 100, active: !!s.active, public: !!s.public, needs_address: !!s.needs_address }));
  const hours = (await db.prepare("SELECT * FROM hours ORDER BY weekday, start_min").all()).results
    .map(h => ({ weekday: h.weekday, start: fmt(h.start_min), end: fmt(h.end_min) }));
  const blocks = (await db.prepare("SELECT * FROM blocks WHERE ends_at > ? ORDER BY starts_at").bind(new Date().toISOString()).all()).results;
  return json({ services, hours, blocks });
}

export async function onRequestPut({ request, env }) {
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const b = await body(request), db = env.DB, stmts = [];
  if (Array.isArray(b.services)) {
    for (const s of b.services) {
      const name = text(s.name, 120), price = cents(s.price), dur = int(s.duration_min, 5, 600, null);
      if (!s.id || !name || price === null || !dur) return fail("Each service needs a name, price and length.");
      stmts.push(db.prepare(`UPDATE services SET name=?, description=?, duration_min=?, pad_before_min=?, pad_after_min=?, price_cents=?, active=? WHERE id=?`)
        .bind(name, text(s.description, 500), dur, int(s.pad_before_min, 0, 240, 0), int(s.pad_after_min, 0, 240, 0), price, s.active ? 1 : 0, String(s.id)));
    }
  }
  if (Array.isArray(b.hours)) {
    const rows = [];
    for (const h of b.hours) {
      const wd = int(h.weekday, 0, 6, null), s = hm(h.start), e = hm(h.end);
      if (wd === null || s === null || e === null || e <= s) return fail("Check your hours: each open day needs a start and an end after it.");
      rows.push([wd, s, e]);
    }
    stmts.push(db.prepare("DELETE FROM hours"));
    for (const r of rows) stmts.push(db.prepare("INSERT INTO hours (weekday, start_min, end_min) VALUES (?, ?, ?)").bind(...r));
  }
  if (stmts.length) await db.batch(stmts);
  return json({ ok: true });
}
