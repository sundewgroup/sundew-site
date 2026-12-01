// Admin screen API: access control, private pages, shade + charge, fees, settings and time off.
// Same SQLite stand-in and simulated Stripe/Resend as api.test.js.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { statements, MIGRATIONS } from "../lib/schema.js";
import { localToUtc } from "../lib/time.js";

import * as me from "../functions/api/me.js";
import * as card from "../functions/api/card/index.js";
import * as cardConfirm from "../functions/api/card/confirm.js";
import * as bookings from "../functions/api/bookings/index.js";
import * as slots from "../functions/api/slots.js";
import * as eventApi from "../functions/api/events/[slug].js";
import * as authStart from "../functions/api/auth/start.js";
import * as authVerify from "../functions/api/auth/verify.js";
import * as adminBookings from "../functions/api/admin/bookings/index.js";
import * as complete from "../functions/api/admin/bookings/[id]/complete.js";
import * as fee from "../functions/api/admin/bookings/[id]/fee.js";
import * as adminCancel from "../functions/api/admin/bookings/[id]/cancel.js";
import * as adminEvents from "../functions/api/admin/events/index.js";
import * as adminEvent from "../functions/api/admin/events/[id].js";
import * as settings from "../functions/api/admin/settings.js";
import * as blocks from "../functions/api/admin/blocks.js";
import * as gifts from "../functions/api/gifts/index.js";
import * as giftConfirm from "../functions/api/gifts/confirm.js";
import * as giftCheck from "../functions/api/gifts/check.js";

function d1(sqlite) {
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => { const r = sqlite.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
    _all: () => { const s = sqlite.prepare(sql); return { results: /^\s*select/i.test(sql) ? s.all(...args) : (s.run(...args), []) }; },
  });
  return { prepare: sql => stmt(sql), batch: async list => list.map(s => s._all()) };
}

const sent = [], stripeCalls = [];
let declineNext = false;
const unpaid = new Set();
globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  if (url === "https://api.resend.com/emails") { sent.push(JSON.parse(opts.body)); return new Response("{}"); }
  const path = url.slice(25); stripeCalls.push([opts.method, path, String(opts.body || ""), opts.headers]);
  if (path === "/payment_intents" && declineNext) { declineNext = false; return new Response(JSON.stringify({ error: { message: "Your card was declined." } }), { status: 402 }); }
  const out = path === "/customers" ? { id: "cus_1" }
    : path === "/setup_intents" ? { id: "seti_1", client_secret: "s" }
    : path.startsWith("/setup_intents/") ? { id: "seti_1", status: "succeeded", customer: "cus_1", payment_method: "pm_1" }
    : path.startsWith("/payment_methods/") ? { id: "pm_1", card: { brand: "visa", last4: "4242" } }
    : path === "/payment_intents" ? { id: "pi_" + stripeCalls.length, status: "succeeded" }
    : path === "/checkout/sessions" ? { id: "cs_test_" + stripeCalls.length, url: "https://checkout.stripe.com/c/pay/cs_test" }
    : path.startsWith("/checkout/sessions/") ? { id: path.split("/")[3], payment_status: unpaid.has(path.split("/")[3]) ? "unpaid" : "paid" }
    : { id: "x" };
  return new Response(JSON.stringify(out));
};

const sqlite = new DatabaseSync(":memory:");
for (const st of statements()) sqlite.exec(st);
for (const m of MIGRATIONS) { try { sqlite.exec(m); } catch (e) { if (!/duplicate column/i.test(e.message)) throw e; } }
const env = { DB: d1(sqlite), RESEND_API_KEY: "re", STRIPE_SECRET_KEY: "sk_test_x", ADMIN_EMAILS: "boss@sundew.test" };

async function call(mod, method, path, { tok, body, params } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (tok) headers.Cookie = tok;
  const request = new Request("https://x.test" + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const res = await mod["onRequest" + method[0] + method.slice(1).toLowerCase()]({ request, env, params: params || {} });
  return { status: res.status, data: await res.json() };
}
async function signIn(email) {
  await call(authStart, "POST", "/x", { body: { email } });
  const code = /(\d{6})/.exec(sent.at(-1).subject)[1];
  const v = await authVerify.onRequestPost({ request: new Request("https://x.test/x", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, code }) }), env });
  return v.headers.get("Set-Cookie").split(";")[0];
}
async function readyClient(email, name) {
  const t = await signIn(email);
  await call(me, "PUT", "/api/me", { tok: t, body: { name, phone: "214-555-0199" } });
  await call(card, "POST", "/api/card", { tok: t });
  await call(cardConfirm, "POST", "/api/card/confirm", { tok: t, body: { setupIntent: "seti_1" } });
  return t;
}

const D = (() => { const d = new Date(Date.now() + 10 * 864e5); while (d.getUTCDay() !== 4) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); })();
const at = min => localToUtc(D, min).toISOString();

let ADMIN, CLIENT, bookingId;
test("only admin emails can use the admin API", async () => {
  CLIENT = await readyClient("dee@example.com", "Dee Client");
  ADMIN = await signIn("Boss@Sundew.test");
  assert.equal((await call(settings, "GET", "/api/admin/settings")).status, 401);
  assert.equal((await call(settings, "GET", "/api/admin/settings", { tok: CLIENT })).status, 403);
  assert.equal((await call(adminBookings, "GET", "/api/admin/bookings", { tok: CLIENT })).status, 403);
  assert.equal((await call(settings, "GET", "/api/admin/settings", { tok: ADMIN })).status, 200);
});

test("admin creates a sorority page; clients book it by its link", async () => {
  const bad = await call(adminEvents, "POST", "/api/admin/events", { tok: ADMIN, body: { title: "Kappa", date: D, start: "14:00", end: "13:00", slot_min: 15, price: 65 } });
  assert.equal(bad.status, 400);
  const r = await call(adminEvents, "POST", "/api/admin/events", { tok: ADMIN, body: { kind: "sorority", title: "Kappa Kappa Gamma", date: D, start: "14:00", end: "15:00", slot_min: 15, gap_min: 0, capacity_per_slot: 1, price: 65, location: "SMU", pad_before_min: 30, pad_after_min: 30, active: true } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.slug, "kappa-kappa-gamma");
  assert.equal((await call(adminEvents, "POST", "/api/admin/events", { tok: ADMIN, body: { title: "Kappa Kappa Gamma", date: D, start: "14:00", end: "15:00", slot_min: 15, price: 65 } })).status, 409);
  const ev = await call(eventApi, "GET", "/x", { params: { slug: "kappa-kappa-gamma" } });
  assert.equal(ev.data.slots.length, 4);
  assert.equal(ev.data.event.price_cents, 6500);
  // the page's time (plus travel) is blocked for public home visits
  const pub = (await call(slots, "GET", `/api/slots?service=signature&date=${D}`)).data.slots;
  assert.ok(!pub.includes(at(13 * 60 + 30)) && pub.includes(at(16 * 60)));
  const b = await call(bookings, "POST", "/api/bookings", { tok: CLIENT, body: { event: "kappa-kappa-gamma", start: at(14 * 60 + 15) } });
  assert.equal(b.status, 200, JSON.stringify(b.data));
  // list shows the booked count and the local times for editing
  const list = (await call(adminEvents, "GET", "/api/admin/events", { tok: ADMIN })).data.events;
  assert.equal(list[0].booked, 1);
  assert.equal(list[0].start, "14:00");
  // a page with bookings can be turned off but not deleted
  assert.equal((await call(adminEvent, "DELETE", "/x", { tok: ADMIN, params: { id: String(list[0].id) } })).status, 409);
  const off = await call(adminEvent, "PUT", "/x", { tok: ADMIN, params: { id: String(list[0].id) }, body: { ...list[0], active: false } });
  assert.equal(off.status, 200, JSON.stringify(off.data));
  assert.equal((await call(eventApi, "GET", "/x", { params: { slug: "kappa-kappa-gamma" } })).status, 404);
});

test("schedule lists appointments with client details", async () => {
  const r = await call(bookings, "POST", "/api/bookings", { tok: CLIENT, body: { service: "signature", start: at(600), address: "5 Elm St, Dallas" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  bookingId = r.data.id;
  const s = await call(adminBookings, "GET", `/api/admin/bookings?from=${D}&days=1`, { tok: ADMIN });
  const b = s.data.bookings.find(x => x.id === bookingId);
  assert.equal(b.client_name, "Dee Client");
  assert.equal(b.client_phone, "214-555-0199");
  assert.equal(b.title, "The Sundew Signature");
  assert.equal(b.has_card, true);
});

test("complete: records the shade and charges the saved card once", async () => {
  const p = { id: String(bookingId) };
  declineNext = true;
  const declined = await call(complete, "POST", "/x", { tok: ADMIN, params: p, body: { shade: "Medium, violet base", charge: true } });
  assert.equal(declined.status, 402);
  assert.match(declined.data.error, /declined/);
  assert.equal(sqlite.prepare("SELECT status FROM bookings WHERE id = ?").get(bookingId).status, "booked");
  const ok = await call(complete, "POST", "/x", { tok: ADMIN, params: p, body: { shade: "Medium, violet base", shadeNotes: "Rinse at 4 hours", charge: true } });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(ok.data.paid_cents, 15000);
  const pi = stripeCalls.filter(c => c[1] === "/payment_intents").at(-1);
  assert.match(pi[2], /amount=15000/);
  assert.match(pi[2], /off_session=true/);
  assert.match(pi[2], /customer=cus_1/);
  // the client sees their shade (once, not duplicated by the retry)
  const mine = (await call(me, "GET", "/api/me", { tok: CLIENT })).data;
  assert.deepEqual(mine.shades.map(s => s.shade), ["Medium, violet base"]);
  // completing again doesn't charge again
  const n = stripeCalls.filter(c => c[1] === "/payment_intents").length;
  await call(complete, "POST", "/x", { tok: ADMIN, params: p, body: { shade: "Medium, violet base" } });
  assert.equal(stripeCalls.filter(c => c[1] === "/payment_intents").length, n);
  // a fee can't be charged on top of a completed appointment
  assert.equal((await call(fee, "POST", "/x", { tok: ADMIN, params: p, body: {} })).status, 400);
});

test("no-show fee and Sundew cancellations", async () => {
  const day2 = new Date(Date.parse(D + "T12:00:00Z") + 7 * 864e5).toISOString().slice(0, 10);
  const r = await call(bookings, "POST", "/api/bookings", { tok: CLIENT, body: { service: "signature", start: localToUtc(day2, 600).toISOString(), address: "5 Elm St, Dallas" } });
  const id = String(r.data.id);
  const f = await call(fee, "POST", "/x", { tok: ADMIN, params: { id }, body: { reason: "no_show" } });
  assert.equal(f.status, 200, JSON.stringify(f.data));
  assert.equal(f.data.paid_cents, 4000);
  assert.equal(sqlite.prepare("SELECT status FROM bookings WHERE id = ?").get(+id).status, "no_show");
  assert.equal((await call(fee, "POST", "/x", { tok: ADMIN, params: { id }, body: {} })).status, 400);  // only once
  const r2 = await call(bookings, "POST", "/api/bookings", { tok: CLIENT, body: { service: "signature", start: localToUtc(day2, 780).toISOString(), address: "5 Elm St, Dallas" } });
  assert.equal((await call(adminCancel, "POST", "/x", { tok: ADMIN, params: { id: String(r2.data.id) } })).status, 200);
  assert.equal((await call(adminCancel, "POST", "/x", { tok: ADMIN, params: { id: String(r2.data.id) } })).status, 400);
});

test("settings: hours, prices and time off change what clients can book", async () => {
  const s = (await call(settings, "GET", "/api/admin/settings", { tok: ADMIN })).data;
  assert.deepEqual(s.hours.map(h => h.weekday), [2, 3, 4, 5, 6]);
  assert.equal(s.hours[0].start, "09:00");
  // bad hours are refused and nothing changes
  assert.equal((await call(settings, "PUT", "/x", { tok: ADMIN, body: { hours: [{ weekday: 4, start: "18:00", end: "09:00" }] } })).status, 400);
  // Thursday only, 12:00 to 15:00; Signature now $160
  const svc = s.services.map(v => v.id === "signature" ? { ...v, price: 160 } : v);
  const put = await call(settings, "PUT", "/x", { tok: ADMIN, body: { services: svc, hours: [{ weekday: 4, start: "12:00", end: "15:00" }] } });
  assert.equal(put.status, 200, JSON.stringify(put.data));
  const after = (await call(settings, "GET", "/api/admin/settings", { tok: ADMIN })).data;
  assert.equal(after.services.find(v => v.id === "signature").price_cents, 16000);
  const day3 = new Date(Date.parse(D + "T12:00:00Z") + 7 * 864e5).toISOString().slice(0, 10);
  let open = (await call(slots, "GET", `/api/slots?service=signature&date=${day3}`)).data.slots;
  assert.ok(open.includes(localToUtc(day3, 720).toISOString()));
  assert.ok(!open.includes(localToUtc(day3, 900).toISOString()));
  // all-day time off closes the day
  const blk = await call(blocks, "POST", "/x", { tok: ADMIN, body: { date: day3, start: "00:00", end: "24:00", note: "Vacation" } });
  assert.equal(blk.status, 200, JSON.stringify(blk.data));
  open = (await call(slots, "GET", `/api/slots?service=signature&date=${day3}`)).data.slots;
  assert.equal(open.length, 0);
  await call(blocks, "DELETE", `/api/admin/blocks?id=${blk.data.id}`, { tok: ADMIN });
  open = (await call(slots, "GET", `/api/slots?service=signature&date=${day3}`)).data.slots;
  assert.ok(open.length > 0);
});

import * as reminders from "../functions/api/cron/reminders.js";

test("emails: confirmation, thank-you with shade, and one reminder the day before", async () => {
  const subjects = () => sent.map(m => m.subject);
  assert.ok(subjects().some(s => s.startsWith("You're booked")));
  const thanks = sent.find(m => m.subject === "Thank you for tanning with Sundew");
  assert.ok(thanks && thanks.html.includes("Medium, violet base") && thanks.to[0] === "dee@example.com");
  assert.equal(sent.filter(m => m.subject === "Thank you for tanning with Sundew").length, 1);   // not again on re-save
  assert.ok(subjects().includes("Your Sundew appointment is cancelled"));
  // an appointment 20 hours away gets exactly one reminder
  const soon = new Date(Date.now() + 20 * 36e5), end = new Date(soon.getTime() + 36e5);
  const cid = sqlite.prepare("SELECT id FROM clients WHERE email = 'dee@example.com'").get().id;
  const id = Number(sqlite.prepare(`INSERT INTO bookings (client_id, service_id, starts_at, ends_at, block_start, block_end, address, price_cents)
    VALUES (?, 'signature', ?, ?, ?, ?, '5 Elm St', 15000)`).run(cid, soon.toISOString(), end.toISOString(), soon.toISOString(), end.toISOString()).lastInsertRowid);
  const n = sent.length;
  const r1 = await call(reminders, "GET", "/api/cron/reminders");
  assert.equal(r1.data.sent, 1);
  assert.match(sent.at(-1).subject, /^Reminder: your Sundew tan/);
  assert.equal((await call(reminders, "GET", "/api/cron/reminders")).data.sent, 0);
  assert.equal(sent.length, n + 1);
  assert.ok(sqlite.prepare("SELECT reminder_sent_at FROM bookings WHERE id = ?").get(id).reminder_sent_at);
});

import * as contact from "../functions/api/contact.js";

test("contact form: saves, emails hello@ with reply-to, ignores spam, rate-limits", async () => {
  const post = (fields, ip = "1.2.3.4") => {
    const fd = new FormData(); for (const [k, v] of Object.entries(fields)) fd.append(k, v);
    return contact.onRequestPost({ request: new Request("https://x.test/api/contact", { method: "POST", body: fd, headers: { "CF-Connecting-IP": ip } }), env });
  };
  const good = { first: "Kim", last: "Lee", email: "kim@example.com", topic: "Bridal", message: "Wedding June 6, party of 6", date: "2027-06-06" };
  const n = sent.length;
  let r = await post(good);
  assert.equal(r.status, 200);
  const m = sent.at(-1);
  assert.equal(sent.length, n + 1);
  assert.equal(m.to[0], "hello@sundewgroup.com");
  assert.equal(m.reply_to, "kim@example.com");
  assert.match(m.subject, /Bridal from Kim Lee/);
  assert.equal(sqlite.prepare("SELECT emailed FROM messages ORDER BY id DESC").get().emailed, 1);
  // missing fields
  assert.equal((await post({ first: "Kim", email: "bad", topic: "x", message: "hi" })).status, 400);
  // spam trap: accepted silently, nothing sent
  r = await post({ ...good, company: "spam inc" });
  assert.equal(r.status, 200);
  assert.equal(sent.length, n + 1);
  // rate limit: 5 per hour per connection
  for (let i = 0; i < 4; i++) await post(good, "9.9.9.9");
  assert.equal((await post(good, "9.9.9.9")).status, 200);
  assert.equal((await post(good, "9.9.9.9")).status, 429);
});


test("gift cards: buy through Stripe, email the code once, redeem against a booking", async () => {
  assert.equal((await call(gifts, "POST", "/api/gifts", { body: { amount: 10, buyerEmail: "a@b.co" } })).status, 400);
  const r = await call(gifts, "POST", "/api/gifts", { body: { amount: 100, buyerName: "Mom", buyerEmail: "mom@example.com", toName: "Dee", toEmail: "dee@example.com", message: "Merry Christmas" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.match(r.data.url, /checkout\.stripe\.com/);
  const co = stripeCalls.filter(c => c[1] === "/checkout/sessions").at(-1);
  assert.match(co[2], /unit_amount%5D=10000/);
  const session = sqlite.prepare("SELECT checkout_session FROM gift_cards ORDER BY id DESC").get().checkout_session;
  // unpaid sessions don't activate
  unpaid.add(session);
  assert.equal((await call(giftConfirm, "GET", `/api/gifts/confirm?session=${session}`)).status, 402);
  unpaid.delete(session);
  const before = sent.length;
  const c1 = await call(giftConfirm, "GET", `/api/gifts/confirm?session=${session}`);
  assert.equal(c1.status, 200, JSON.stringify(c1.data));
  assert.match(c1.data.code, /^GLOW-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.equal(sent.length, before + 2);                     // buyer and recipient
  assert.ok(sent.at(-1).text.includes(c1.data.code));
  const c2 = await call(giftConfirm, "GET", `/api/gifts/confirm?session=${session}`);
  assert.equal(c2.data.code, c1.data.code);
  assert.equal(sent.length, before + 2);                     // not emailed twice
  const chk = await call(giftCheck, "GET", `/api/gifts/check?code=${c1.data.code.toLowerCase().replace(/-/g, " ")}`);
  assert.equal(chk.data.balance_cents, 10000);
  assert.equal((await call(giftCheck, "GET", "/api/gifts/check?code=GLOW-AAAA-AAAA")).status, 404);

  // book with the code: $100 gift comes off a $150 tan, card pays $50
  sqlite.exec("DELETE FROM hours; INSERT INTO hours (weekday, start_min, end_min) VALUES (4, 540, 1140); UPDATE services SET price_cents = 15000, active = 1 WHERE id = 'signature'");
  const day3 = new Date(Date.parse(D + "T12:00:00Z") + 14 * 864e5).toISOString().slice(0, 10);
  const bad = await call(bookings, "POST", "/api/bookings", { tok: CLIENT, body: { service: "signature", start: localToUtc(day3, 900).toISOString(), address: "5 Elm St, Dallas", giftCode: "GLOW-NOPE-NOPE" } });
  assert.equal(bad.status, 400);
  const bk = await call(bookings, "POST", "/api/bookings", { tok: CLIENT, body: { service: "signature", start: localToUtc(day3, 900).toISOString(), address: "5 Elm St, Dallas", giftCode: c1.data.code } });
  assert.equal(bk.status, 200, JSON.stringify(bk.data));
  const id = String(bk.data.id);
  declineNext = true;
  assert.equal((await call(complete, "POST", "/x", { tok: ADMIN, params: { id }, body: {} })).status, 402);
  assert.equal(sqlite.prepare("SELECT balance_cents FROM gift_cards WHERE code = ?").get(c1.data.code).balance_cents, 10000);   // restored after decline
  const done = await call(complete, "POST", "/x", { tok: ADMIN, params: { id }, body: {} });
  assert.equal(done.status, 200, JSON.stringify(done.data));
  assert.equal(done.data.paid_cents, 15000);
  assert.equal(done.data.gift_cents, 10000);
  assert.match(stripeCalls.filter(c => c[1] === "/payment_intents").at(-1)[2], /amount=5000/);
  assert.equal(sqlite.prepare("SELECT balance_cents FROM gift_cards WHERE code = ?").get(c1.data.code).balance_cents, 0);
});
