// POST /api/auth/start { email } -> emails a 6-digit sign-in code
import { json, fail, body } from "../../../lib/http.js";
import { normEmail, validEmail, createLoginCode } from "../../../lib/auth.js";
import { sendEmail, codeEmail } from "../../../lib/email.js";

export async function onRequestPost({ request, env }) {
  const email = normEmail((await body(request)).email);
  if (!validEmail(email)) return fail("Please check your email address.");
  const r = await createLoginCode(env.DB, email);
  if (r.error) return fail(r.error, 429);
  try { await sendEmail(env, { to: email, ...codeEmail(r.code) }); }
  catch (e) { return fail(e.message, 502); }
  return json({ ok: true });
}
