// Runs before every API request: makes sure the database tables exist (once per server instance).
import { statements, MIGRATIONS } from "../../lib/schema.js";
import { fail } from "../../lib/http.js";

let ready = null;

export async function onRequest({ env, next }) {
  if (!env.DB) return fail("The booking database isn't connected yet.", 503);
  ready ||= (async () => {
    await env.DB.batch(statements().map(s => env.DB.prepare(s)));
    for (const m of MIGRATIONS) {
      try { await env.DB.prepare(m).run(); } catch (e) { if (!/duplicate column/i.test(e.message)) throw e; }
    }
  })().catch(e => { ready = null; throw e; });
  try { await ready; } catch (e) { return fail("The booking database isn't ready: " + e.message, 503); }
  return next();
}
