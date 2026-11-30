// Sundew client app: sign-in (Firebase), saved card (Stripe), booking and the client portal.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, sendEmailVerification, signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const TZ = "America/Chicago";
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = c => "$" + (c / 100).toFixed(c % 100 ? 2 : 0);
const fmtDay = d => new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long", month: "long", day: "numeric" }).format(new Date(d));
const fmtTime = d => new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(d));
const fmtWhen = d => fmtDay(d) + " at " + fmtTime(d);
const localDate = d => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

let config, auth, user = null;
const ready = (async () => {
  config = await (await fetch("/api/config")).json();
  if (!config.firebase) throw new Error("Sign-in isn't connected yet.");
  auth = getAuth(initializeApp(config.firebase));
  await new Promise(r => onAuthStateChanged(auth, u => { user = u; r(); document.dispatchEvent(new Event("sundew:auth")); }));
})();

async function api(path, opts = {}) {
  const headers = { "Content-Type": "application/json" };
  if (user) headers.Authorization = "Bearer " + await user.getIdToken();
  const r = await fetch(path, { ...opts, headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || "Something went wrong. Please try again."); e.status = r.status; throw e; }
  return j;
}

const authErrors = {
  "auth/invalid-credential": "That email and password don't match.",
  "auth/user-not-found": "There's no account with that email.",
  "auth/wrong-password": "That email and password don't match.",
  "auth/email-already-in-use": "There's already an account with that email. Sign in instead.",
  "auth/weak-password": "Please use at least 8 characters.",
  "auth/invalid-email": "Please check the email address.",
  "auth/too-many-requests": "Too many attempts. Please wait a minute and try again.",
};

// ---------- sign in / create account ----------
function renderSignIn(el, done) {
  let mode = "create";
  const draw = () => {
    el.innerHTML = `
      <h2 class="step-title">${mode === "create" ? "Create your Sundew account" : "Sign in"}</h2>
      <p class="hint">${mode === "create" ? "Your account keeps your appointments, your custom shade and your saved card in one place." : "Welcome back."}</p>
      <form class="form" novalidate>
        <label>Email<input name="email" type="email" autocomplete="email" required></label>
        <label>Password<input name="password" type="password" autocomplete="${mode === "create" ? "new-password" : "current-password"}" minlength="8" required></label>
        <button class="btn btn-dark" type="submit">${mode === "create" ? "Create account" : "Sign in"}</button>
        <p class="status" role="status" aria-live="polite"></p>
      </form>
      <p class="switch">${mode === "create" ? 'Already have an account? <a href="#" data-mode="signin">Sign in</a>' : 'New to Sundew? <a href="#" data-mode="create">Create an account</a> &middot; <a href="#" data-reset>Forgot password?</a>'}</p>`;
    const f = $("form", el), st = $(".status", el);
    f.addEventListener("submit", async e => {
      e.preventDefault();
      const email = f.email.value.trim(), pw = f.password.value;
      if (!f.checkValidity()) { st.textContent = "Please enter your email and a password of at least 8 characters."; return; }
      st.textContent = "One moment…";
      try {
        if (mode === "create") {
          const c = await createUserWithEmailAndPassword(auth, email, pw);
          sendEmailVerification(c.user).catch(() => {});
        } else {
          await signInWithEmailAndPassword(auth, email, pw);
        }
        user = auth.currentUser; done();
      } catch (err) { st.textContent = authErrors[err.code] || "That didn't work. Please try again."; }
    });
    el.querySelectorAll("[data-mode]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); mode = a.dataset.mode; draw(); }));
    const reset = $("[data-reset]", el);
    if (reset) reset.addEventListener("click", async e => {
      e.preventDefault();
      const email = f.email.value.trim();
      if (!email) { st.textContent = "Enter your email above first."; return; }
      try { await sendPasswordResetEmail(auth, email); st.textContent = "Check your email for a link to reset your password."; }
      catch (err) { st.textContent = authErrors[err.code] || "That didn't work. Please try again."; }
    });
  };
  draw();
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
    const elements = stripe.elements({ clientSecret, appearance: { theme: "flat", variables: { fontFamily: "Georgia, serif", borderRadius: "0px", colorPrimary: "#000" } } });
    const pe = elements.create("payment", { layout: "tabs" });
    $(".card-element", el).innerHTML = ""; pe.mount($(".card-element", el)); btn.disabled = false;
    f.addEventListener("submit", async e => {
      e.preventDefault(); btn.disabled = true; st.textContent = "Saving your card…";
      const { error, setupIntent } = await stripe.confirmSetup({ elements, redirect: "if_required" });
      if (error) { st.textContent = error.message; btn.disabled = false; return; }
      try { await api("/api/card/confirm", { method: "POST", body: { setupIntent: setupIntent.id } }); done(); }
      catch (err) { st.textContent = err.message; btn.disabled = false; }
    });
  } catch (err) { st.textContent = err.message; }
}

// Walks a signed-out or new client through account, details and card. Resolves when ready to book.
async function ensureReady(el) {
  await ready;
  if (!user) await new Promise(r => renderSignIn(el, r));
  let me = await api("/api/me");
  if (!me.profile.name || !me.profile.phone) { await new Promise(r => renderProfile(el, me.profile, r)); me = await api("/api/me"); }
  if (!me.card) { await new Promise(r => renderCard(el, r)); me = await api("/api/me"); }
  el.innerHTML = "";
  return me;
}

// ---------- booking page (/book) ----------
async function bookingPage(root) {
  const state = { service: null, date: null, start: null };
  const { services } = await (await fetch("/api/services")).json();
  const pick = $("#step-service", root), dates = $("#step-date", root), times = $("#step-time", root), finish = $("#step-finish", root);

  pick.innerHTML = services.map(s => `
    <button class="choice" type="button" data-id="${esc(s.id)}">
      <span class="choice-name">${esc(s.name)}</span>
      <span class="choice-meta">${money(s.price_cents)} &middot; ${s.duration_min} min</span>
      <span class="choice-desc">${esc(s.description)}</span>
    </button>`).join("");
  pick.querySelectorAll(".choice").forEach(b => b.addEventListener("click", () => {
    pick.querySelectorAll(".choice").forEach(x => x.classList.toggle("on", x === b));
    state.service = services.find(s => s.id === b.dataset.id); state.start = null;
    drawDates(); times.innerHTML = ""; finish.innerHTML = "";
  }));

  function drawDates() {
    const today = new Date(); const days = [];
    for (let i = 0; i < 28; i++) days.push(new Date(today.getTime() + i * 864e5));
    dates.innerHTML = `<h2 class="step-title">Choose a day</h2><div class="days">${days.map(d => {
      const ds = localDate(d);
      return `<button class="day" type="button" data-date="${ds}"><span>${new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(d)}</span><strong>${new Intl.DateTimeFormat("en-US", { timeZone: TZ, day: "numeric" }).format(d)}</strong><span>${new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short" }).format(d)}</span></button>`;
    }).join("")}</div>`;
    dates.querySelectorAll(".day").forEach(b => b.addEventListener("click", () => {
      dates.querySelectorAll(".day").forEach(x => x.classList.toggle("on", x === b));
      state.date = b.dataset.date; state.start = null; finish.innerHTML = ""; drawTimes();
    }));
  }

  async function drawTimes() {
    times.innerHTML = `<p class="hint">Finding open times…</p>`;
    const { slots } = await (await fetch(`/api/slots?service=${encodeURIComponent(state.service.id)}&date=${state.date}`)).json();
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
      <p class="summary"><strong>${esc(state.service.name)}</strong><br>${fmtWhen(state.start)}<br>${money(state.service.price_cents)}, charged after your appointment to your ${esc(me.card.brand)} ending ${esc(me.card.last4)}</p>
      <form class="form" novalidate>
        ${state.service.needs_address ? `<label>Address for your appointment<input name="address" autocomplete="street-address" required placeholder="Street, unit, city"></label>` : ""}
        <label>Anything we should know? <small>(optional)</small><textarea name="notes" rows="3" placeholder="Gate code, parking, the event you're tanning for"></textarea></label>
        <button class="btn btn-dark" type="submit">Book appointment</button>
        <p class="status" role="status" aria-live="polite"></p>
      </form>`;
    const f = $("form", finish), st = $(".status", finish);
    f.addEventListener("submit", async e => {
      e.preventDefault(); st.textContent = "Booking…";
      try {
        await api("/api/bookings", { method: "POST", body: { service: state.service.id, start: state.start, address: f.address?.value, notes: f.notes.value } });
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
    $("[data-signout]", holder).addEventListener("click", async () => { await signOut(auth); location.href = "/"; });
  };
  draw();
}

const root = document.querySelector("[data-app]");
if (root) {
  const run = root.dataset.app === "book" ? bookingPage : accountPage;
  run(root).catch(err => { root.insertAdjacentHTML("beforeend", `<p class="status">${esc(err.message)}</p>`); });
}
