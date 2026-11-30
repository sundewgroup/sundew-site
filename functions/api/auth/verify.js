// POST /api/auth/verify { email, code } -> signs in (sets the session cookie)
import { json, fail, body } from "../../../lib/http.js";
import { normEmail, checkLoginCode, createSession, sessionCookie } from "../../../lib/auth.js";

export async function onRequestPost({ request, env }) {
  const b = await body(request);
  const email = normEmail(b.email);
  if (!(await checkLoginCode(env.DB, email, b.code))) return fail("That code isn't right or has expired. Check the latest email, or ask for a new code.", 401);
  await env.DB.prepare("INSERT OR IGNORE INTO clients (uid, email) VALUES (?, ?)").bind("email:" + email, email).run();
  const client = await env.DB.prepare("SELECT id FROM clients WHERE email = ?").bind(email).first();
  const { token, expires } = await createSession(env.DB, client.id);
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(token, expires) });
}
