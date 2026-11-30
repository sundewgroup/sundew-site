// Small helpers shared by the API endpoints.
import { getUser, isAdmin } from "./auth.js";

export const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});
export const fail = (message, status = 400) => json({ error: message }, status);

export async function body(request) {
  try { return await request.json(); } catch { return {}; }
}

// Signed-in user and their client record (created on first sign-in).
export async function requireClient(request, env) {
  const user = await getUser(request, env);
  if (!user) return { error: fail("Please sign in.", 401) };
  let client = await env.DB.prepare("SELECT * FROM clients WHERE uid = ?").bind(user.uid).first();
  if (!client) {
    await env.DB.prepare("INSERT INTO clients (uid, email) VALUES (?, ?)").bind(user.uid, user.email || "").run();
    client = await env.DB.prepare("SELECT * FROM clients WHERE uid = ?").bind(user.uid).first();
  }
  return { user, client };
}

export async function requireAdmin(request, env) {
  const user = await getUser(request, env);
  if (!isAdmin(user, env)) return { error: fail("Not allowed.", 403) };
  return { user };
}

export const dollars = cents => "$" + (cents / 100).toFixed(cents % 100 ? 2 : 0);
