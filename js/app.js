// Sundew client app: sign-in with an emailed code, saved card (Stripe), booking and the client portal.
const TZ = "America/Chicago";
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = c => "$" + (c / 100).toFixed(c % 100 ? 2 : 0);
const fmtDay = d => new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long", month: "long", day: "numeric" }).format(new Date(d));
const fmtTime = d => new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(d));
const fmtWhen = d => fmtDay(d) + " at " + fmtTime(d);
const localDate = d => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

let config;
const ready = (async () => { config = await (await fetch("/api/config")).json(); })();

async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || "Something went wrong. Please try again."); e.status = r.status; throw e; }
  return j;
}

// ---------- sign in with an emailed code ----------
function renderSignIn(el, done) {
  let email = "";
  const askEmail = (msg = "") => {
    el.innerHTML = `
      <h2 class="step-title">Your email</h2>
      <p class="hint">We'll email you a 6-digit code. No password needed. Your Sundew account keeps your appointments, your custom shade and your saved card in one place.</p>
      <form class="form" novalidate>
        <label>Email<input name="email" type="email" inputmode="email" autocomplete="email" required value="${esc(email)}"></label>
        <button class="btn btn-dark" type="submit">Email me a code</button>
        <p class="status" role="status" aria-live="polite">${esc(msg)}</p>
      </form>`;
    const f = $("form", el), st = $(".status", el);
    f.email.focus();
    f.addEventListener("submit", async e => {
      e.preventDefault();
      email = f.email.value.trim();
      if (!f.checkValidity()) { st.textContent = "Please check your email address."; return; }
      st.textContent = "Sending your code…"; $("button", f).disabled = true;
      try { await api("/api/auth/start", { method: "POST", body: { email } }); askCode(); }
      catch (err) { st.textContent = err.message; $("button", f).disabled = false; }
    });
  };
  const askCode = () => {
    el.innerHTML = `
      <h2 class="step-title">Check your email</h2>
      <p class="hint">We sent a 6-digit code to <strong>${esc(email)}</strong>. Keep this page open, then type the code here.</p>
      <form class="form" novalidate>
        <label>Code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" required class="code-input"></label>
        <button class="btn btn-dark" type="submit">Continue</button>
        <p class="status" role="status" aria-live="polite"></p>
      </form>
      <p class="switch"><button class="link-btn" data-resend disabled>Send a new code</button> &middot; <button class="link-btn" data-change>Use a different email</button></p>
      <p class="hint spam" hidden>No email yet? Check your spam or promotions folder.</p>`;
    const f = $("form", el), st = $(".status", el), resend = $("[data-resend]", el);
    f.code.focus();
    setTimeout(() => { resend.disabled = false; }, 30000);
    setTimeout(() => { const s = $(".spam", el); if (s) s.hidden = false; }, 45000);
    const submit = async () => {
      const code = f.code.value.replace(/\D/g, "");
      if (code.length !== 6) { st.textContent = "The code has 6 digits."; return; }
      st.textContent = "Checking…";
      try { await api("/api/auth/verify", { method: "POST", body: { email, code } }); done(); }
      catch (err) { st.textContent = err.message; f.code.select(); }
    };
    f.addEventListener("submit", e => { e.preventDefault(); submit(); });
    f.code.addEventListener("input", () => { if (f.code.value.replace(/\D/g, "").length === 6) submit(); });
    resend.addEventListener("click", async () => {
      resend.disabled = true; st.textContent = "Sending a new code…";
      try { await api("/api/auth/start", { method: "POST", body: { email } }); st.textContent = "New code sent."; }
      catch (err) { st.textContent = err.message; }
      setTimeout(() => { resend.disabled = false; }, 30000);
    });
    $("[data-change]", el).addEventListener("click", () => askEmail());
  };
  askEmail();
}

// ---------- name and mobile ----------
function renderProfile(el, profile, done) {
  el.innerHTML = `
    <h2 class="step-title">Your details</h2>
    <p class="hint">We'll text your appointment reminders to this number.</p>
    <form class="form" novalidate>
      <label>Full name<input name="name" autocomplete="name" required value="${esc(profile.name)}"></label>
      <label>Mobile number<input name="phone" type="tel" autocomplete="tel" required value="${esc(profile.phone)}"></label>
      <button class="btn btn-dark" type="submit">Save</button>
      <p class="status" role="status" aria-live="polite"></p>
    </form>`;
  const f = $("form", el), st = $(".status", el);
  f.addEventListener("submit", async e => {
    e.preventDefault(); st.textContent = "Saving…";
    try { await api("/api/me", { method: "PUT", body: { name: f.name.value, phone: f.phone.value } }); done(); }
    catch (err) { st.textContent = err.message; }
  });
}

// ---------- save a card with Stripe ----------
let stripeLoaded;
function loadStripe() {
  stripeLoaded ||= new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = "https://js.stripe.com/v3/";
    s.onload = res; s.onerror = () => rej(new Error("Couldn't load the secure card form.")); document.head.appendChild(s);
  });
  return stripeLoaded;
}
async function renderCard(el, done) {
  el.innerHTML = `
    <h2 class="step-title">Save a card</h2>
    <p class="hint">Nothing is charged now. Your card is charged after your appointment is complete. A $40 fee applies to cancellations inside 12 hours (see our <a href="/terms">Terms</a>).</p>
    <form class="form card-form" novalidate>
      <div class="card-element"><p class="hint">Loading the secure card form…</p></div>
      <button class="btn btn-dark" type="submit" disabled>Save card</button>
      <p class="status" role="status" aria-live="polite"></p>
    </form>`;
  const f = $("form", el), st = $(".status", el), btn = $("button", f);
  try {
    if (!config.stripeKey) throw new Error("Card saving isn't connected yet.");
    const [{ clientSecret }] = await Promise.all([api("/api/card", { method: "POST" }), loadStripe()]);
    const stripe = window.Stripe(config.stripeKey);
    // Card-only field (number, expiry, CVC, ZIP): no other payment methods are ever shown.
    const card = stripe.elements().create("card", { style: { base: { fontFamily: "Georgia, serif", fontSize: "16px", color: "#000", "::placeholder": { color: "#888" } } } });
    $(".card-element", el).innerHTML = ""; card.mount($(".card-element", el)); btn.disabled = false;
    f.addEventListener("submit", async e => {
      e.preventDefault(); btn.disabled = true; st.textContent = "Saving your card…";
      const { error, setupIntent } = await stripe.confirmCardSetup(clientSecret, { payment_method: { card } });
      if (error) { st.textContent = error.message; btn.disabled = false; return; }
      try { await api("/api/card/confirm", { method: "POST", body: { setupIntent: setupIntent.id } }); done(); }
      catch (err) { st.textContent = err.message; btn.disabled = false; }
    });
  } catch (err) { st.textContent = err.message; }
}

// Walks a signed-out or new client through account, details and card. Resolves when ready to book.
async function ensureReady(el) {
  await ready;
  let me;
  try { me = await api("/api/me"); }
  catch (err) {
    if (err.status !== 401) throw err;
    await new Promise(r => renderSignIn(el, r));
    me = await api("/api/me");
  }
  // Admins signing in for the admin screen skip the client steps (name, card).
  if (me.admin && new URLSearchParams(location.search).get("next") === "/admin") { location.href = "/admin"; return new Promise(() => {}); }
  if (!me.profile.name || !me.profile.phone) { await new Promise(r => renderProfile(el, me.profile, r)); me = await api("/api/me"); }
  if (!me.card) { await new Promise(r => renderCard(el, r)); me = await api("/api/me"); }
  el.innerHTML = "";
  return me;
}

// ---------- booking page (/book) ----------
async function bookingPage(root) {
  const state = { service: null, date: null, start: null, guests: 1 };
  const isGroup = s => (s.max_guests || 1) > 1;
  const total = () => state.service.price_cents * state.guests;
  const { services } = await (await fetch("/api/services")).json();
  const pick = $("#step-service", root), dates = $("#step-date", root), times = $("#step-time", root), finish = $("#step-finish", root);

  pick.innerHTML = services.map(s => `
    <button class="choice" type="button" data-id="${esc(s.id)}">
      <span class="choice-name">${esc(s.name)}</span>
      <span class="choice-meta">${isGroup(s) ? `${money(s.price_cents)} a person &middot; ${s.min_guests} guests or more` : `${money(s.price_cents)} &middot; ${s.duration_min} min`}</span>
      <span class="choice-desc">${esc(s.description)}</span>
    </button>`).join("");
  pick.querySelectorAll(".choice").forEach(b => b.addEventListener("click", () => {
    pick.querySelectorAll(".choice").forEach(x => x.classList.toggle("on", x === b));
    state.service = services.find(s => s.id === b.dataset.id); state.start = null; state.date = null;
    state.guests = isGroup(state.service) ? state.service.min_guests : 1;
    drawDates(); times.innerHTML = ""; finish.innerHTML = "";
  }));

  function drawDates() {
    const today = new Date(); const days = [];
    for (let i = 0; i < 28; i++) days.push(new Date(today.getTime() + i * 864e5));
    const g = state.service, guestPicker = isGroup(g) ? `<h2 class="step-title">How many guests?</h2>
      <div class="guests"><button class="day" type="button" data-step="-1" aria-label="Fewer guests">&minus;</button><strong class="guest-n">${state.guests}</strong><button class="day" type="button" data-step="1" aria-label="More guests">+</button>
      <span class="hint guest-total">${money(total())} total &middot; about ${g.duration_min * state.guests} min</span></div>` : "";
    dates.innerHTML = guestPicker + `<h2 class="step-title">Choose a day</h2><div class="days">${days.map(d => {
      const ds = localDate(d);
      return `<button class="day" type="button" data-date="${ds}"><span>${new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(d)}</span><strong>${new Intl.DateTimeFormat("en-US", { timeZone: TZ, day: "numeric" }).format(d)}</strong><span>${new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short" }).format(d)}</span></button>`;
    }).join("")}</div>`;
    dates.querySelectorAll("[data-step]").forEach(b => b.addEventListener("click", () => {
      state.guests = Math.min(g.max_guests, Math.max(g.min_guests, state.guests + Number(b.dataset.step)));
      $(".guest-n", dates).textContent = state.guests;
      $(".guest-total", dates).innerHTML = `${money(total())} total &middot; about ${g.duration_min * state.guests} min`;
      state.start = null; finish.innerHTML = ""; if (state.date) drawTimes();
    }));
    dates.querySelectorAll(".day[data-date]").forEach(b => b.addEventListener("click", () => {
      dates.querySelectorAll(".day[data-date]").forEach(x => x.classList.toggle("on", x === b));
      state.date = b.dataset.date; state.start = null; finish.innerHTML = ""; drawTimes();
    }));
  }

  async function drawTimes() {
    times.innerHTML = `<p class="hint">Finding open times…</p>`;
    const { slots } = await (await fetch(`/api/slots?service=${encodeURIComponent(state.service.id)}&date=${state.date}&guests=${state.guests}`)).json();
    times.innerHTML = `<h2 class="step-title">Choose a time</h2>` + (slots.length
      ? `<div class="times">${slots.map(s => `<button class="time" type="button" data-start="${s}">${fmtTime(s)}</button>`).join("")}</div>`
      : `<p class="hint">No open times that day. Please try another day.</p>`);
    times.querySelectorAll(".time").forEach(b => b.addEventListener("click", () => {
      times.querySelectorAll(".time").forEach(x => x.classList.toggle("on", x === b));
      state.start = b.dataset.start; drawFinish();
    }));
  }

  async function drawFinish() {
    finish.scrollIntoView({ behavior: "smooth", block: "start" });
    const holder = document.createElement("div"); finish.innerHTML = ""; finish.appendChild(holder);
    let me;
    try { me = await ensureReady(holder); } catch (err) { holder.innerHTML = `<p class="status">${esc(err.message)}</p>`; return; }
    finish.innerHTML = `
      <h2 class="step-title">Confirm your appointment</h2>
      <p class="summary"><strong>${esc(state.service.name)}</strong>${isGroup(state.service) ? ` for ${state.guests}` : ""}<br>${fmtWhen(state.start)}<br>${money(total())}, charged after your appointment to your ${esc(me.card.brand)} ending ${esc(me.card.last4)}</p>
      <form class="form" novalidate>
        ${state.service.needs_address ? `<label>Address for your appointment<input name="address" autocomplete="street-address" required placeholder="Street, unit, city"></label>` : ""}
        <label>Anything we should know? <small>(optional)</small><textarea name="notes" rows="3" placeholder="Gate code, parking, the event you're tanning for"></textarea></label>
        <label>Gift card code <small>(optional)</small><input name="gift" autocomplete="off" placeholder="GLOW-XXXX-XXXX"></label>
        <button class="btn btn-dark" type="submit">Book appointment</button>
        <p class="status" role="status" aria-live="polite"></p>
      </form>`;
    const f = $("form", finish), st = $(".status", finish);
    f.addEventListener("submit", async e => {
      e.preventDefault(); st.textContent = "Booking…";
      try {
        await api("/api/bookings", { method: "POST", body: { service: state.service.id, guests: state.guests, start: state.start, address: f.address?.value, notes: f.notes.value, giftCode: f.gift.value.trim() || undefined } });
        finish.innerHTML = `<h2 class="step-title">You're booked.</h2><p class="summary">${esc(state.service.name)}<br>${fmtWhen(state.start)}</p><p><a class="btn btn-dark" href="/account">See my appointments</a></p>`;
        times.innerHTML = ""; dates.innerHTML = "";
      } catch (err) { st.textContent = err.message; if (err.status === 409) drawTimes(); }
    });
  }
}

// ---------- client portal (/account) ----------
async function accountPage(root) {
  const holder = $("#account-body", root);
  try { await ensureReady(holder); } catch (err) { holder.innerHTML = `<p class="status">${esc(err.message)}</p>`; return; }
  const draw = async () => {
    const me = await api("/api/me");
    const now = Date.now();
    const upcoming = me.bookings.filter(b => b.status === "booked" && new Date(b.starts_at) > now).reverse();
    const past = me.bookings.filter(b => !(b.status === "booked" && new Date(b.starts_at) > now));
    holder.innerHTML = `
      <div class="portal">
        <section>
          <h2 class="step-title">Upcoming</h2>
          ${upcoming.length ? upcoming.map(b => `
            <div class="appt"><div><strong>${esc(b.title)}</strong><br>${fmtWhen(b.starts_at)}${b.address ? `<br><span class="hint">${esc(b.address)}</span>` : ""}</div>
            <button class="link-btn" data-cancel="${b.id}" data-when="${esc(b.starts_at)}">Cancel</button></div>`).join("")
            : `<p class="hint">No upcoming appointments. <a href="/book">Book a tan</a></p>`}
        </section>
        <section>
          <h2 class="step-title">Your shade</h2>
          ${me.shades.length ? me.shades.map((s, i) => `<div class="appt"><div>${i === 0 ? "<strong>Current: </strong>" : ""}${esc(s.shade)}${s.notes ? `<br><span class="hint">${esc(s.notes)}</span>` : ""}</div><span class="hint">${fmtDay(s.created_at)}</span></div>`).join("")
            : `<p class="hint">After your first tan, your custom shade is saved here so every visit starts where the last one left off.</p>`}
        </section>
        <section>
          <h2 class="step-title">Past appointments</h2>
          ${past.length ? past.map(b => `<div class="appt"><div>${esc(b.title)}<br><span class="hint">${fmtWhen(b.starts_at)}</span></div><span class="hint">${{ booked: "Booked", completed: "Completed", cancelled: "Cancelled", no_show: "Missed" }[b.status] || esc(b.status)}</span></div>`).join("") : `<p class="hint">None yet.</p>`}
        </section>
        <section>
          <h2 class="step-title">Your details</h2>
          <p>${esc(me.profile.name)}<br>${esc(me.profile.email)}<br>${esc(me.profile.phone)}</p>
          <p>Card: ${esc(me.card.brand)} ending ${esc(me.card.last4)} &middot; <button class="link-btn" data-card>Change card</button></p>
          <p><button class="link-btn" data-signout>Sign out</button></p>
          <div class="sub"></div>
        </section>
      </div>`;
    holder.querySelectorAll("[data-cancel]").forEach(b => b.addEventListener("click", async () => {
      const late = (new Date(b.dataset.when) - Date.now()) / 36e5 < 12;
      if (!confirm(late ? "This appointment is less than 12 hours away, so the $40 late-cancellation fee applies. Cancel anyway?" : "Cancel this appointment?")) return;
      try { await api(`/api/bookings/${b.dataset.cancel}/cancel`, { method: "POST" }); draw(); } catch (err) { alert(err.message); }
    }));
    $("[data-card]", holder).addEventListener("click", () => renderCard($(".sub", holder), draw));
    $("[data-signout]", holder).addEventListener("click", async () => { await api("/api/auth/signout", { method: "POST" }); location.href = "/"; });
  };
  draw();
}

// ---------- private booking page (/e/<link>) for a sorority day, apartment building or event ----------
async function eventPage(root) {
  const slug = decodeURIComponent(location.pathname.replace(/^\/e\//, "").replace(/\/$/, ""));
  const head = $("#event-head", root), times = $("#step-time", root), finish = $("#step-finish", root);
  const load = async () => { const r = await fetch("/api/events/" + encodeURIComponent(slug)); return { r, data: await r.json().catch(() => ({})) }; };
  let { r, data } = await load();
  if (!r.ok) { head.innerHTML = `<h1>Booking page not found</h1><p class="lead">${esc(data.error || "This link isn't active.")} Please check the link you were sent, or <a href="/book">book a home visit</a>.</p>`; return; }
  const series = data.series || null;
  let evs = series ? data.events : [{ ...data.event, slots: data.slots }];
  let ev = series ? null : evs[0], start = null, pair = false;
  const base = series || ev;
  document.title = base.title + " — Sundew";
  const pairLine = base.pair_price_cents != null && base.pair_price_cents / 2 < base.price_cents ? ` &middot; ${money(base.pair_price_cents / 2)} each with a neighbor` : "";
  head.innerHTML = series
    ? `<p class="kicker">Residents only</p><h1>${esc(base.title)}</h1>
       <p class="lead">${base.location ? esc(base.location) + "<br>" : ""}${money(base.price_cents)} a tan${pairLine}</p>
       ${base.description ? `<p>${esc(base.description)}</p>` : ""}
       <p class="hint">Pick an evening and a time, then create your Sundew account and save a card. Nothing is charged until after your tan.</p>`
    : `<h1>${esc(ev.title)}</h1>
       <p class="lead">${fmtDay(ev.starts_at)}, ${fmtTime(ev.starts_at)} to ${fmtTime(ev.ends_at)}${ev.location ? `<br>${esc(ev.location)}` : ""}<br>${money(ev.price_cents)} per tan${pairLine} &middot; ${ev.slot_min}-minute spots</p>
       ${ev.description ? `<p>${esc(ev.description)}</p>` : ""}
       <p class="hint">Pick a time, then create your Sundew account and save a card. Nothing is charged until after your tan.</p>`;
  const price = () => pair ? ev.pair_price_cents : ev.price_cents;
  const draw = async (fresh) => {
    if (fresh) { ({ r, data } = await load()); evs = series ? data.events : [{ ...data.event, slots: data.slots }]; if (ev) ev = evs.find(x => x.slug === ev.slug) || null; }
    if (series && !evs.length) {
      times.innerHTML = `<h2 class="step-title">No evenings open right now</h2><p>New resident evenings are announced on Instagram first. Follow <a href="https://instagram.com/sundewdallas" target="_blank" rel="noopener">@sundewdallas</a> and check back here.</p>`;
      return;
    }
    const days = series ? `<h2 class="step-title">Choose an evening</h2><div class="choices">${evs.map(x => `<button class="choice${ev && ev.slug === x.slug ? " on" : ""}" type="button" data-ev="${esc(x.slug)}"><span class="choice-name">${fmtDay(x.starts_at)}</span><span class="choice-meta">${fmtTime(x.starts_at)} to ${fmtTime(x.ends_at)}</span></button>`).join("")}</div>` : "";
    let body = "";
    if (ev) {
      const pairOk = ev.pair_price_cents != null;
      const usable = ev.slots.filter(s => pair ? s.pairOpen : s.open);
      body = `<h2 class="step-title">Choose a time</h2>
        ${pairOk ? `<label class="check"><input type="checkbox" data-pair ${pair ? "checked" : ""}> Booking with a neighbor? Two tans back to back, ${money(ev.pair_price_cents / 2)} each (${money(ev.pair_price_cents)} total).</label>` : ""}
        ${usable.length ? `<div class="times">${ev.slots.map(s => { const ok = pair ? s.pairOpen : s.open; return `<button class="time${start === s.start && ok ? " on" : ""}" type="button" data-start="${s.start}" ${ok ? "" : "disabled"}>${fmtTime(s.start)}</button>`; }).join("")}</div>`
          : `<p class="hint">${pair ? "No two spots in a row are left this evening. Try booking one tan each, or another evening." : "Every spot is taken. Message us on Instagram to join the waitlist."}</p>`}`;
    }
    times.innerHTML = days + body;
    times.querySelectorAll("[data-ev]").forEach(bt => bt.addEventListener("click", () => { ev = evs.find(x => x.slug === bt.dataset.ev); start = null; finish.innerHTML = ""; draw(false); }));
    const pc = times.querySelector("[data-pair]");
    if (pc) pc.addEventListener("change", () => { pair = pc.checked; start = null; finish.innerHTML = ""; draw(false); });
    times.querySelectorAll(".time:not([disabled])").forEach(bt => bt.addEventListener("click", () => {
      times.querySelectorAll(".time").forEach(x => x.classList.toggle("on", x === bt));
      start = bt.dataset.start; confirmStep();
    }));
  };
  async function confirmStep() {
    finish.scrollIntoView({ behavior: "smooth", block: "start" });
    const holder = document.createElement("div"); finish.innerHTML = ""; finish.appendChild(holder);
    let me;
    try { me = await ensureReady(holder); } catch (err) { holder.innerHTML = `<p class="status">${esc(err.message)}</p>`; return; }
    finish.innerHTML = `
      <h2 class="step-title">Confirm your spot</h2>
      <p class="summary"><strong>${esc(ev.title)}</strong>${pair ? " &middot; you and a neighbor" : ""}<br>${fmtWhen(start)}<br>${money(price())}, charged after your tan to your ${esc(me.card.brand)} ending ${esc(me.card.last4)}</p>
      <form class="form" novalidate>
        ${ev.needs_unit ? `<label>Apartment number<input name="unit" required autocomplete="address-line2"></label>` : ""}
        <label>${pair ? "Your neighbor's name and apartment, and anything we should know" : "Anything we should know? <small>(optional)</small>"}<textarea name="notes" rows="3"></textarea></label>
        <button class="btn btn-dark" type="submit">Book my spot</button>
        <p class="status" role="status" aria-live="polite"></p>
      </form>`;
    const f = $("form", finish), st = $(".status", finish);
    f.addEventListener("submit", async e => {
      e.preventDefault(); st.textContent = "Booking…";
      try {
        await api("/api/bookings", { method: "POST", body: { event: ev.slug, start, pair, unit: f.unit?.value, notes: f.notes.value } });
        finish.innerHTML = `<h2 class="step-title">You're booked.</h2><p class="summary">${esc(ev.title)}${pair ? " &middot; you and a neighbor" : ""}<br>${fmtWhen(start)}</p><p><a class="btn btn-dark" href="/account">See my appointments</a></p>`;
        times.innerHTML = "";
      } catch (err) { st.textContent = err.message; if (err.status === 409) draw(true); }
    });
  }
  draw(false);
}

// ---------- gift cards (/gift) ----------
async function giftPage(root) {
  const holder = $("#gift-body", root);
  const session = new URLSearchParams(location.search).get("session");
  if (session) {
    holder.innerHTML = `<p class="hint">Confirming your gift card…</p>`;
    try {
      const g = await api(`/api/gifts/confirm?session=${encodeURIComponent(session)}`);
      holder.innerHTML = `<h2 class="step-title">Your gift is ready.</h2>
        <p class="summary">${money(g.amount_cents)} Sundew gift card${g.to_name ? ` for ${esc(g.to_name)}` : ""}<br><strong class="gift-code">${esc(g.code)}</strong></p>
        <p>We emailed it to ${esc(g.buyer_email)}${g.to_email ? ` and to ${esc(g.to_email)}` : ""}. To use it, book at sundewgroup.com/book and enter the code when confirming.</p>
        <p><a class="btn btn-line" href="/gift">Send another</a></p>`;
    } catch (err) { holder.innerHTML = `<p class="status">${esc(err.message)}</p>`; }
    return;
  }
  const presets = [[150, "The Signature"], [275, "The Bride"], [460, "A party of four"]];
  holder.innerHTML = `
    <h2 class="step-title">Choose an amount</h2>
    <div class="choices gift-amounts">${presets.map(([d, n]) => `<button class="choice" type="button" data-amt="${d}"><span class="choice-name">$${d}</span><span class="choice-meta">${n}</span></button>`).join("")}
      <button class="choice" type="button" data-amt=""><span class="choice-name">Your amount</span><span class="choice-meta">$25 to $2,000</span></button></div>
    <form class="form" novalidate>
      <label class="custom-amt" hidden>Amount in dollars<input name="amount" type="number" min="25" max="2000" step="1" inputmode="numeric"></label>
      <label>Your name<input name="buyerName" autocomplete="name" required></label>
      <label>Your email <small>(we send the gift card here)</small><input name="buyerEmail" type="email" autocomplete="email" required></label>
      <label>Their name <small>(optional)</small><input name="toName"></label>
      <label>Their email <small>(optional, we'll send it to them too)</small><input name="toEmail" type="email"></label>
      <label>A note <small>(optional)</small><textarea name="message" rows="2" maxlength="300"></textarea></label>
      <button class="btn btn-dark" type="submit">Continue to payment</button>
      <p class="status" role="status" aria-live="polite"></p>
    </form>`;
  const f = $("form", holder), st = $(".status", holder), custom = $(".custom-amt", holder);
  let amount = 150;
  holder.querySelectorAll("[data-amt]").forEach(b => b.addEventListener("click", () => {
    holder.querySelectorAll("[data-amt]").forEach(x => x.classList.toggle("on", x === b));
    amount = b.dataset.amt ? Number(b.dataset.amt) : null; custom.hidden = !!b.dataset.amt;
    if (!b.dataset.amt) f.amount.focus();
  }));
  holder.querySelector("[data-amt]").classList.add("on");
  f.addEventListener("submit", async e => {
    e.preventDefault(); st.textContent = "Opening secure payment…";
    try {
      const r = await api("/api/gifts", { method: "POST", body: { amount: amount ?? f.amount.value, buyerName: f.buyerName.value, buyerEmail: f.buyerEmail.value, toName: f.toName.value, toEmail: f.toEmail.value, message: f.message.value } });
      location.href = r.url;
    } catch (err) { st.textContent = err.message; }
  });
}

const root = document.querySelector("[data-app]");
if (root) {
  const run = { book: bookingPage, event: eventPage, gift: giftPage }[root.dataset.app] || accountPage;
  run(root).catch(err => { root.insertAdjacentHTML("beforeend", `<p class="status">${esc(err.message)}</p>`); });
}
