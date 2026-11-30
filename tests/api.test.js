// End-to-end tests of the booking API against a real SQLite database (node:sqlite),
// with Google sign-in keys and Stripe simulated.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { statements } from "../lib/schema.js";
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

// ---- fake Google signing key + Stripe ----
const PROJECT = "sundew-test";
const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await crypto.subtle.exportKey("jwk", kp.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const b64u = b => Buffer.from(b).toString("base64url");
async function token(uid, email) {
  const now = Math.floor(Date.now() / 1000);
  const h = b64u(JSON.stringify({ alg: "RS256", kid: "k1" }));
  const p = b64u(JSON.stringify({ aud: PROJECT, iss: "https://securetoken.google.com/" + PROJECT, sub: uid, email, email_verified: true, iat: now, exp: now + 3600 }));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, new TextEncoder().encode(h + "." + p));
  return `${h}.${p}.${b64u(sig)}`;
}
const stripeCalls = [];
globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  if (url.includes("googleapis.com")) return new Response(JSON.stringify({ keys: [jwk] }), { headers: { "cache-control": "max-age=3600" } });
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
const env = { DB: d1(sqlite), FIREBASE_PROJECT_ID: PROJECT, FIREBASE_API_KEY: "web-key", STRIPE_SECRET_KEY: "sk_test_x", STRIPE_PUBLISHABLE_KEY: "pk_test_x" };

async function call(mod, method, path, { tok, body, params } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (tok) headers.Authorization = "Bearer " + tok;
  const request = new Request("https://x.test" + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const fn = mod["onRequest" + method[0] + method.slice(1).toLowerCase()];
  const res = await fn({ request, env, params: params || {} });
  return { status: res.status, data: await res.json() };
}

// A Thursday far enough ahead to be bookable.
const D = (() => { const d = new Date(Date.now() + 10 * 864e5); while (d.getUTCDay() !== 4) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); })();
const at = min => localToUtc(D, min).toISOString();

test("public config and services", async () => {
  const c = await call(config, "GET", "/api/config");
  assert.equal(c.data.firebase.projectId, PROJECT);
  const s = await call(services, "GET", "/api/services");
  assert.deepEqual(s.data.services.map(x => x.id), ["signature", "bridal"]);
});

test("signed-out users cannot see a portal or book", async () => {
  assert.equal((await call(me, "GET", "/api/me")).status, 401);
  assert.equal((await call(bookings, "POST", "/api/bookings", { body: { service: "signature", start: at(600) } })).status, 401);
  const forged = (await token("u1", "a@b.c")).slice(0, -4) + "AAAA";
  assert.equal((await call(me, "GET", "/api/me", { tok: forged })).status, 401);
});

let A;
test("a new client must add details and a card before booking", async () => {
  A = await token("uid-amy", "amy@example.com");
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
  assert.ok(stripeCalls.some(c => c[1] === "/setup_intents" && c[2].includes("usage=off_session")));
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
  const B = await token("uid-bea", "bea@example.com");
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

test("portal lists appointments; clients can cancel their own only", async () => {
  const p = await call(me, "GET", "/api/me", { tok: A });
  const appt = p.data.bookings.find(b => b.title === "The Sundew Signature");
  assert.ok(appt);
  const B = await token("uid-bea", "bea@example.com");
  assert.equal((await call(cancel, "POST", `/api/bookings/${appt.id}/cancel`, { tok: B, params: { id: String(appt.id) } })).status, 404);
  const c = await call(cancel, "POST", `/api/bookings/${appt.id}/cancel`, { tok: A, params: { id: String(appt.id) } });
  assert.equal(c.status, 200);
  assert.equal(c.data.late, false);
  const reopened = (await call(slots, "GET", `/api/slots?service=signature&date=${D}`)).data.slots;
  assert.ok(reopened.includes(at(600)));
});
