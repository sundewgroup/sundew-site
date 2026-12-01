// End-to-end tests of the booking API against a real SQLite database (node:sqlite),
// with Google sign-in keys and Stripe simulated.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { statements, MIGRATIONS } from "../lib/schema.js";
import { localToUtc } from "../lib/time.js";

import * as config from "../functions/api/config.js";
import * as services from "../functions/api/services.js";
import * as slots from "../functions/api/slots.js";
import * as me from "../functions/api/me.js";
import * as card from "../functions/api/card/index.js";
import * as cardConfirm from "../functions/api/card/confirm.js";
import * as bookings from "../functions/api/bookings/index.js";
import * as cancel from "../functions/api/bookings/[id]/cancel.js";
import * as eventApi from "../functions/api/events/[slug].js";
import * as authStart from "../functions/api/auth/start.js";
import * as authVerify from "../functions/api/auth/verify.js";
import * as authOut from "../functions/api/auth/signout.js";

// ---- D1 stand-in over node:sqlite ----
function d1(sqlite) {
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => { const r = sqlite.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
    _all: () => ({ results: sqlite.prepare(sql).all(...args) }),
  });
  return { prepare: sql => stmt(sql), batch: async list => list.map(s => s._all()) };
}

// ---- fake Resend + Stripe ----
const sentEmails = [];
const stripeCalls = [];
globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  if (url === "https://api.resend.com/emails") { sentEmails.push(JSON.parse(opts.body)); return new Response(JSON.stringify({ id: "em_1" })); }
  if (url.startsWith("https://api.stripe.com/v1")) {
    const path = url.slice(25); stripeCalls.push([opts.method, path, String(opts.body || "")]);
    const out = path === "/customers" ? { id: "cus_1" }
      : path === "/setup_intents" ? { id: "seti_1", client_secret: "seti_1_secret" }
      : path.startsWith("/setup_intents/") ? { id: "seti_1", status: "succeeded", customer: "cus_1", payment_method: "pm_1" }
      : path.startsWith("/payment_methods/") ? { id: "pm_1", type: "card", card: { brand: "visa", last4: "4242" } }
      : { id: "x" };
    return new Response(JSON.stringify(out));
  }
  throw new Error("unexpected fetch " + url);
};

const sqlite = new DatabaseSync(":memory:");
for (const st of statements()) sqlite.exec(st);
for (const m of MIGRATIONS) { try { sqlite.exec(m); } catch (e) { if (!/duplicate column/i.test(e.message)) throw e; } }
const env = { DB: d1(sqlite), RESEND_API_KEY: "re_test", STRIPE_SECRET_KEY: "sk_test_x", STRIPE_PUBLISHABLE_KEY: "pk_test_x" };

async function call(mod, method, path, { tok, body, params } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (tok) headers.Cookie = tok;
  const request = new Request("https://x.test" + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const fn = mod["onRequest" + method[0] + method.slice(1).toLowerCase()];
  const res = await fn({ request, env, params: params || {} });
  return { status: res.status, data: await res.json(), cookie: res.headers.get("Set-Cookie") };
}

// Signs in through the real code flow and returns the session cookie.
async function signIn(email) {
  const st = await call(authStart, "POST", "/api/auth/start", { body: { email } });
  assert.equal(st.status, 200, JSON.stringify(st.data));
  const code = /(\d{6})/.exec(sentEmails.at(-1).subject)[1];
  const v = await call(authVerify, "POST", "/api/auth/verify", { body: { email, code } });
  assert.equal(v.status, 200, JSON.stringify(v.data));
  return v.cookie.split(";")[0];
}

// A Thursday far enough ahead to be bookable.
const D = (() => { const d = new Date(Date.now() + 10 * 864e5); while (d.getUTCDay() !== 3) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); })();
const at = min => localToUtc(D, min).toISOString();

test("public config and services", async () => {
  const c = await call(config, "GET", "/api/config");
  assert.equal(c.data.emailReady, true);
  const s = await call(services, "GET", "/api/services");
  assert.deepEqual(s.data.services.map(x => x.id), ["signature", "bridal", "party"]);
  const party = s.data.services.find(x => x.id === "party");
  assert.equal(party.price_cents, 11500); assert.equal(party.min_guests, 4);
});

test("signed-out users cannot see a portal or book", async () => {
  assert.equal((await call(me, "GET", "/api/me")).status, 401);
  assert.equal((await call(bookings, "POST", "/api/bookings", { body: { service: "signature", start: at(600) } })).status, 401);
  assert.equal((await call(me, "GET", "/api/me", { tok: "sundew_session=" + "ab".repeat(32) })).status, 401);
});

let A, B;
test("a new client must add details and a card before booking", async () => {
  A = await signIn("Amy@Example.com");
  const first = await call(me, "GET", "/api/me", { tok: A });
  assert.equal(first.status, 200);
  assert.equal(first.data.card, null);
  let r = await call(bookings, "POST", "/api/bookings", { tok: A, body: { service: "signature", start: at(600), address: "1 Main St" } });
  assert.equal(r.status, 409);
  assert.match(r.data.error, /name and mobile/);
  assert.equal((await call(me, "PUT", "/api/me", { tok: A, body: { name: "Amy", phone: "12" } })).status, 400);
  assert.equal((await call(me, "PUT", "/api/me", { tok: A, body: { name: "Amy Client", phone: "(214) 555-0100" } })).status, 200);
  r = await call(bookings, "POST", "/api/bookings", { tok: A, body: { service: "signature", start: at(600), address: "1 Main St" } });
  assert.match(r.data.error, /save a card/);
  const si = await call(card, "POST", "/api/card", { tok: A });
  assert.equal(si.data.clientSecret, "seti_1_secret");
  const conf = await call(cardConfirm, "POST", "/api/card/confirm", { tok: A, body: { setupIntent: "seti_1" } });
  assert.deepEqual(conf.data.card, { brand: "visa", last4: "4242" });
  const si0 = stripeCalls.find(c => c[1] === "/setup_intents");
  assert.ok(si0[2].includes("usage=off_session"));
  assert.ok(decodeURIComponent(si0[2]).includes("automatic_payment_methods[allow_redirects]=never"));
  assert.ok(!si0[2].includes("payment_method_types"));
});

test("booking a home visit blocks travel time for everyone", async () => {
  const before = (await call(slots, "GET", `/api/slots?service=signature&date=${D}`)).data.slots;
  assert.ok(before.includes(at(600)) && before.includes(at(660)));
  const r = await call(bookings, "POST", "/api/bookings", { tok: A, body: { service: "signature", start: at(600), address: "1 Main St, Dallas", notes: "Gate 1234" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const after = (await call(slots, "GET", `/api/slots?service=signature&date=${D}`)).data.slots;
  assert.ok(!after.includes(at(600)));
  assert.ok(!after.includes(at(660)));       // 11:00 would need 10:30, still inside 10:00 visit + travel
  assert.ok(after.includes(at(720)));        // 12:00 (from 11:30) is free
  assert.ok(!after.includes(at(510)));       // 8:30 is before opening hours anyway
  // the same time can't be booked twice
  const again = await call(bookings, "POST", "/api/bookings", { tok: A, body: { service: "signature", start: at(600), address: "1 Main St" } });
  assert.equal(again.status, 409);
  // a time off the grid is refused
  assert.equal((await call(bookings, "POST", "/api/bookings", { tok: A, body: { service: "signature", start: at(607), address: "1 Main St" } })).status, 409);
});

test("private event: 15-minute slots fill up and block the public calendar", async () => {
  sqlite.prepare(`INSERT INTO events (slug, title, kind, location, starts_at, ends_at, slot_min, gap_min, capacity_per_slot, price_cents, pad_before_min, pad_after_min)
    VALUES ('kappa', 'Kappa Kappa Gamma', 'sorority', 'SMU', ?, ?, 15, 0, 1, 6500, 30, 30)`).run(at(14 * 60), at(15 * 60));
  const ev = await call(eventApi, "GET", "/api/events/kappa", { params: { slug: "kappa" } });
  assert.equal(ev.data.slots.length, 4);
  B = await signIn("bea@example.com");
  await call(me, "PUT", "/api/me", { tok: B, body: { name: "Bea", phone: "214-555-0101" } });
  await call(card, "POST", "/api/card", { tok: B });
  await call(cardConfirm, "POST", "/api/card/confirm", { tok: B, body: { setupIntent: "seti_1" } });
  // note: both test clients share the fake Stripe customer cus_1, which is fine here
  const ok = await call(bookings, "POST", "/api/bookings", { tok: B, body: { event: "kappa", start: at(14 * 60 + 15) } });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  const full = await call(bookings, "POST", "/api/bookings", { tok: A, body: { event: "kappa", start: at(14 * 60 + 15) } });
  assert.equal(full.status, 409);
  const ev2 = await call(eventApi, "GET", "/api/events/kappa", { params: { slug: "kappa" } });
  assert.deepEqual(ev2.data.slots.map(s => s.open), [true, false, true, true]);
  const pub = (await call(slots, "GET", `/api/slots?service=signature&date=${D}`)).data.slots;
  assert.ok(!pub.includes(at(12 * 60 + 45)));  // 12:45-13:45 + travel overlaps 13:30 setup
  assert.ok(!pub.includes(at(15 * 60 + 30)));  // 15:30 would need travel from 15:00, but the event packs up until 15:30
  assert.ok(pub.includes(at(16 * 60)));        // 16:00 (travel from 15:30) is open
});


test("party bookings: priced per guest, four or more, longer appointment", async () => {
  assert.equal((await call(slots, "GET", `/api/slots?service=party&date=${D}&guests=3`)).status, 400);
  const open = (await call(slots, "GET", `/api/slots?service=party&date=${D}&guests=5`)).data.slots;
  assert.ok(open.includes(at(16 * 60)));
  assert.ok(!open.includes(at(18 * 60)));      // 5 guests x 20 min would run past 7 PM
  const few = await call(bookings, "POST", "/api/bookings", { tok: A, body: { service: "party", guests: 3, start: at(16 * 60), address: "2 Elm St, Dallas" } });
  assert.equal(few.status, 400);
  const r = await call(bookings, "POST", "/api/bookings", { tok: A, body: { service: "party", guests: 5, start: at(16 * 60), address: "2 Elm St, Dallas", notes: "Bachelorette" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const row = sqlite.prepare("SELECT price_cents, guests, notes, starts_at, ends_at FROM bookings WHERE id = ?").get(r.data.id);
  assert.equal(row.price_cents, 57500);
  assert.equal(row.guests, 5);
  assert.equal(row.notes, "Party of 5. Bachelorette");
  assert.equal((new Date(row.ends_at) - new Date(row.starts_at)) / 6e4, 100);
});

test("portal lists appointments; clients can cancel their own only", async () => {
  const p = await call(me, "GET", "/api/me", { tok: A });
  const appt = p.data.bookings.find(b => b.title === "The Sundew Signature");
  assert.ok(appt);
  assert.equal((await call(cancel, "POST", `/api/bookings/${appt.id}/cancel`, { tok: B, params: { id: String(appt.id) } })).status, 404);
  const c = await call(cancel, "POST", `/api/bookings/${appt.id}/cancel`, { tok: A, params: { id: String(appt.id) } });
  assert.equal(c.status, 200);
  assert.equal(c.data.late, false);
  const reopened = (await call(slots, "GET", `/api/slots?service=signature&date=${D}`)).data.slots;
  assert.ok(reopened.includes(at(600)));
});

test("codes: wrong guesses are limited, codes expire after use, and sign-out ends the session", async () => {
  const email = "cara@example.com";
  sqlite.prepare("DELETE FROM login_codes").run();
  await call(authStart, "POST", "/api/auth/start", { body: { email } });
  const code = /(\d{6})/.exec(sentEmails.at(-1).subject)[1];
  assert.equal(sentEmails.at(-1).to[0], email);
  assert.match(sentEmails.at(-1).html, new RegExp(code));
  // asking again within 30 seconds is refused
  assert.equal((await call(authStart, "POST", "/api/auth/start", { body: { email } })).status, 429);
  const wrong = String((+code + 1) % 1000000).padStart(6, "0");
  for (let i = 0; i < 5; i++) assert.equal((await call(authVerify, "POST", "/api/auth/verify", { body: { email, code: wrong } })).status, 401);
  // after 5 wrong tries even the right code is refused
  assert.equal((await call(authVerify, "POST", "/api/auth/verify", { body: { email, code } })).status, 401);
  // a fresh code works once
  sqlite.prepare("UPDATE login_codes SET created_at = '2000-01-01T00:00:00.000Z'").run();
  await call(authStart, "POST", "/api/auth/start", { body: { email } });
  const code2 = /(\d{6})/.exec(sentEmails.at(-1).subject)[1];
  const ok = await call(authVerify, "POST", "/api/auth/verify", { body: { email, code: code2 } });
  assert.equal(ok.status, 200);
  assert.match(ok.cookie, /HttpOnly; Secure; SameSite=Lax/);
  assert.equal((await call(authVerify, "POST", "/api/auth/verify", { body: { email, code: code2 } })).status, 401);
  const C = ok.cookie.split(";")[0];
  assert.equal((await call(me, "GET", "/api/me", { tok: C })).status, 200);
  const out = await call(authOut, "POST", "/api/auth/signout", { tok: C });
  assert.match(out.cookie, /Max-Age=0/);
  assert.equal((await call(me, "GET", "/api/me", { tok: C })).status, 401);
  // codes are stored hashed, never in plain text
  assert.ok(!sqlite.prepare("SELECT code_hash FROM login_codes").all().some(r => r.code_hash.includes(code2)));
});

test("bad email addresses are refused", async () => {
  assert.equal((await call(authStart, "POST", "/api/auth/start", { body: { email: "not-an-email" } })).status, 400);
});

test("resident series link: lists open evenings; a neighbor pair takes two spots at the pair price", async () => {
  const unknown = await call(eventApi, "GET", "/api/events/nobody", { params: { slug: "nobody" } });
  assert.equal(unknown.status, 404);
  const tpl = await call(eventApi, "GET", "/api/events/cortland-residents", { params: { slug: "cortland-residents" } });
  assert.equal(tpl.status, 200);
  assert.equal(tpl.data.events.length, 0);           // only the turned-off template so far
  sqlite.prepare(`INSERT INTO events (slug, title, kind, location, starts_at, ends_at, slot_min, gap_min, capacity_per_slot, price_cents, pad_before_min, pad_after_min, needs_unit, series, pair_price_cents)
    VALUES ('cortland-1', 'Cortland West Village resident evening', 'residence', 'Cortland West Village', ?, ?, 20, 0, 1, 9500, 30, 30, 1, 'cortland-residents', 17000)`).run(at(17 * 60), at(18 * 60));
  const list = await call(eventApi, "GET", "/api/events/cortland-residents", { params: { slug: "cortland-residents" } });
  assert.equal(list.data.events.length, 1);
  assert.deepEqual(list.data.events[0].slots.map(s => s.pairOpen), [true, true, false]);
  const p = await call(bookings, "POST", "/api/bookings", { tok: B, body: { event: "cortland-1", start: at(17 * 60), pair: true, unit: "214" } });
  assert.equal(p.status, 200, JSON.stringify(p.data));
  const row = sqlite.prepare("SELECT price_cents, guests, ends_at FROM bookings WHERE id = ?").get(p.data.id);
  assert.equal(row.price_cents, 17000);
  assert.equal(row.guests, 2);
  assert.equal(row.ends_at, at(17 * 60 + 40));
  const clash = await call(bookings, "POST", "/api/bookings", { tok: A, body: { event: "cortland-1", start: at(17 * 60 + 20), unit: "300" } });
  assert.equal(clash.status, 409);
  const after = await call(eventApi, "GET", "/api/events/cortland-residents", { params: { slug: "cortland-residents" } });
  assert.deepEqual(after.data.events[0].slots.map(s => s.open), [false, false, true]);
});

test("Thursday evenings are kept for residents: public visits end by 5 PM", async () => {
  const T = (() => { const d = new Date(Date.now() + 10 * 864e5); while (d.getUTCDay() !== 4) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); })();
  const list = (await call(slots, "GET", `/api/slots?service=signature&date=${T}`)).data.slots;
  assert.ok(list.length > 0);
  assert.ok(list.every(iso => new Date(iso) <= localToUtc(T, 16 * 60)));   // 60-minute visit starting 4 PM at the latest
  const tpl = sqlite.prepare("SELECT slot_min, price_cents FROM events WHERE slug = 'cortland-template'").get();
  assert.deepEqual({ ...tpl }, { slot_min: 25, price_cents: 8500 });
});
