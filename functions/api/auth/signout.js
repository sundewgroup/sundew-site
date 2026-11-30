// POST /api/auth/signout -> ends this device's session
import { json } from "../../../lib/http.js";
import { endSession, clearCookie } from "../../../lib/auth.js";

export async function onRequestPost({ request, env }) {
  await endSession(request, env);
  return json({ ok: true }, 200, { "Set-Cookie": clearCookie() });
}
