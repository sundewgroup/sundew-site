// Small helpers shared by the API endpoints.
import { getClient, isAdmin } from "./auth.js";

export const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
});
export const fail = (message, status = 400) => json({ error: message }, status);

export async function body(request) {
  try { return await request.json(); } catch { return {}; }
}

// The signed-in client (from the session cookie).
export async function requireClient(request, env) {
  const client = await getClient(request, env);
  if (!client) return { error: fail("Please sign in.", 401) };
  return { client };
}

export async function requireAdmin(request, env) {
  const client = await getClient(request, env);
  if (!client) return { error: fail("Please sign in.", 401) };
  if (!isAdmin(client, env)) return { error: fail("Not allowed.", 403) };
  return { client };
}

export const dollars = cents => "$" + (cents / 100).toFixed(cents % 100 ? 2 : 0);
