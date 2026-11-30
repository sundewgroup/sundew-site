// The signed-in client's portal: profile, saved card, appointments and shade history.
import { json, fail, body, requireClient } from "../../lib/http.js";
import { isAdmin } from "../../lib/auth.js";

export async function onRequestGet({ request, env }) {
  const { client, error } = await requireClient(request, env);
  if (error) return error;
  const [bk, sh] = await env.DB.batch([
    env.DB.prepare(`SELECT b.id, b.starts_at, b.ends_at, b.status, b.price_cents, b.address,
        COALESCE(s.name, e.title) AS title, e.location
      FROM bookings b LEFT JOIN services s ON s.id = b.service_id LEFT JOIN events e ON e.id = b.event_id
      WHERE b.client_id = ? ORDER BY b.starts_at DESC LIMIT 100`).bind(client.id),
    env.DB.prepare("SELECT shade, notes, created_at FROM shades WHERE client_id = ? ORDER BY created_at DESC").bind(client.id),
  ]);
  return json({
    profile: { email: client.email, name: client.name, phone: client.phone },
    admin: isAdmin(client, env),
    card: client.payment_method ? { brand: client.card_brand, last4: client.card_last4 } : null,
    bookings: bk.results,
    shades: sh.results,
  });
}

export async function onRequestPut({ request, env }) {
  const { client, error } = await requireClient(request, env);
  if (error) return error;
  const b = await body(request);
  const name = String(b.name || "").trim().slice(0, 100);
  const phone = String(b.phone || "").replace(/[^\d+()\-\s]/g, "").trim().slice(0, 30);
  if (!name) return fail("Please add your name.");
  if (phone.replace(/\D/g, "").length < 10) return fail("Please add a mobile number for reminders.");
  await env.DB.prepare("UPDATE clients SET name = ?, phone = ? WHERE id = ?").bind(name, phone, client.id).run();
  return json({ ok: true });
}
