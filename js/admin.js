// Sundew admin screen: schedule (shade, charge, fees), private booking pages, services, hours and time off.
const TZ = "America/Chicago";
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = c => "$" + (c / 100).toFixed(c % 100 ? 2 : 0);
const fmtDay = d => new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long", month: "long", day: "numeric" }).format(new Date(d));
const fmtTime = d => new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(d));
const localDate = d => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const KINDS = { sorority: "Sorority day", residence: "Apartment building", event: "Other event" };
const STATUS = { booked: "Booked", completed: "Completed", cancelled: "Cancelled", no_show: "No-show" };

async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || "Something went wrong. Please try again."); e.status = r.status; throw e; }
  return j;
}
const formData = f => Object.fromEntries($$("[name]", f).map(i => [i.name, i.type === "checkbox" ? i.checked : i.value]));

const body = $("#admin-body");

async function start() {
  try { await api("/api/admin/settings"); }
  catch (err) {
    body.innerHTML = err.status === 401
      ? `<p class="lead">Sign in first with your admin email, then come back to this page.</p><p><a class="btn btn-dark" href="/account?next=/admin">Sign in</a></p>`
      : err.status === 403
        ? `<p class="lead">This account isn't an admin. Sign out on <a href="/account">My account</a> and sign in with your Sundew admin email.</p>`
        : `<p class="status">${esc(err.message)}</p>`;
    return;
  }
  body.innerHTML = `
    <nav class="tabs" role="tablist">
      <button class="tab on" data-tab="schedule">Schedule</button>
      <button class="tab" data-tab="events">Private pages</button>
      <button class="tab" data-tab="settings">Services &amp; hours</button>
    </nav>
    <div id="tab-body"></div>`;
  const tabs = { schedule, events, settings };
  $$(".tab", body).forEach(t => t.addEventListener("click", () => {
    $$(".tab", body).forEach(x => x.classList.toggle("on", x === t));
    location.hash = t.dataset.tab; tabs[t.dataset.tab]($("#tab-body"));
  }));
  const first = tabs[location.hash.slice(1)] ? location.hash.slice(1) : "schedule";
  $(`[data-tab="${first}"]`, body).click();
}

// ---------- schedule ----------
async function schedule(el, from = localDate(new Date(Date.now() - 7 * 864e5))) {
  el.innerHTML = `<p class="hint">Loading…</p>`;
  let data;
  try { data = await api(`/api/admin/bookings?from=${from}&days=45`); } catch (err) { el.innerHTML = `<p class="status">${esc(err.message)}</p>`; return; }
  const byDay = {};
  for (const b of data.bookings) (byDay[localDate(new Date(b.starts_at))] ||= []).push(b);
  const today = localDate(new Date());
  el.innerHTML = `
    <p class="hint">Last 7 days and the next 5 weeks. After each tan, record the shade and charge the card.</p>
    ${Object.keys(byDay).length ? Object.entries(byDay).map(([day, list]) => `
      <h2 class="step-title${day === today ? " today" : ""}">${fmtDay(list[0].starts_at)}${day === today ? " (today)" : ""}</h2>
      ${list.map(card).join("")}`).join("") : `<p>No appointments in this window.</p>`}`;
  $$("[data-act]", el).forEach(btn => btn.addEventListener("click", () => act(btn, el, from)));
}

function card(b) {
  const past = new Date(b.starts_at) < Date.now();
  const paid = b.paid_cents ? ` &middot; paid ${money(b.paid_cents)}` : "";
  const actions = [];
  if (b.status === "booked") {
    actions.push(`<button class="btn btn-dark btn-sm" data-act="complete" data-id="${b.id}">${past ? "Complete &amp; charge" : "Complete"}</button>`);
    if (past) actions.push(`<button class="link-btn" data-act="noshow" data-id="${b.id}">No-show fee</button>`);
    actions.push(`<button class="link-btn" data-act="cancel" data-id="${b.id}">Cancel</button>`);
  }
  if (b.late_cancel && !b.paid_cents) actions.push(`<button class="link-btn" data-act="latefee" data-id="${b.id}">Charge $40 late-cancel fee</button>`);
  return `
    <div class="admin-appt status-${b.status}" id="b${b.id}">
      <div class="when">${fmtTime(b.starts_at)}</div>
      <div class="what">
        <strong>${esc(b.client_name || b.client_email)}</strong> &middot; ${esc(b.title)}${b.event_slug ? "" : ` &middot; ${money(b.price_cents)}`}
        <br><a href="tel:${esc(b.client_phone)}">${esc(b.client_phone)}</a> &middot; <a href="mailto:${esc(b.client_email)}">${esc(b.client_email)}</a>
        ${b.address ? `<br>${esc(b.address)}` : ""}
        ${b.notes ? `<br><span class="hint">${esc(b.notes).replace(/\n/g, "<br>")}</span>` : ""}
        <br><span class="hint">${STATUS[b.status] || esc(b.status)}${paid}${b.shade ? ` &middot; shade: ${esc(b.shade)}` : b.last_shade ? ` &middot; last shade: ${esc(b.last_shade)}` : ""}${b.has_card ? ` &middot; ${esc(b.card_brand)} ${esc(b.card_last4)}` : " &middot; no card"}</span>
        ${actions.length ? `<div class="actions">${actions.join(" ")}</div>` : ""}
        <div class="sub"></div>
      </div>
    </div>`;
}

async function act(btn, el, from) {
  const id = btn.dataset.id, box = $(`#b${id} .sub`, el), reload = () => schedule(el, from);
  const b = (await api(`/api/admin/bookings?from=${from}&days=45`)).bookings.find(x => String(x.id) === id);
  if (btn.dataset.act === "complete") {
    box.innerHTML = `
      <form class="form compact" novalidate>
        <label>Shade used<input name="shade" value="${esc(b.last_shade || "")}" placeholder="e.g. Medium, 10% violet base"></label>
        <label>Shade notes <small>(optional, the client sees this)</small><input name="shadeNotes"></label>
        <label class="check"><input type="checkbox" name="charge" ${b.has_card ? "checked" : "disabled"}> Charge their card</label>
        <label>Amount ($)<input name="amount" inputmode="decimal" value="${b.price_cents / 100}"></label>
        <button class="btn btn-dark btn-sm" type="submit">Save</button>
        <p class="status" role="status"></p>
      </form>`;
    const f = $("form", box), st = $(".status", box);
    f.addEventListener("submit", async e => {
      e.preventDefault();
      const v = formData(f);
      if (v.charge && !confirm(`Charge $${v.amount} to ${b.client_name}'s ${b.card_brand} ending ${b.card_last4}?`)) return;
      st.textContent = "Saving…";
      try { await api(`/api/admin/bookings/${id}/complete`, { method: "POST", body: { shade: v.shade, shadeNotes: v.shadeNotes, amount: v.amount, charge: !!v.charge } }); reload(); }
      catch (err) { st.textContent = err.message; }
    });
  } else if (btn.dataset.act === "noshow" || btn.dataset.act === "latefee") {
    const late = btn.dataset.act === "latefee";
    const amount = prompt(`${late ? "Late-cancellation" : "No-show"} fee to charge ${b.client_name}'s ${b.card_brand} ending ${b.card_last4} ($):`, "40");
    if (amount === null) return;
    try { await api(`/api/admin/bookings/${id}/fee`, { method: "POST", body: { amount, reason: late ? "late_cancel" : "no_show" } }); reload(); }
    catch (err) { alert(err.message); }
  } else if (btn.dataset.act === "cancel") {
    if (!confirm(`Cancel ${b.client_name}'s appointment? No fee is charged. Let them know yourself.`)) return;
    try { await api(`/api/admin/bookings/${id}/cancel`, { method: "POST" }); reload(); } catch (err) { alert(err.message); }
  }
}

// ---------- private booking pages ----------
async function events(el) {
  el.innerHTML = `<p class="hint">Loading…</p>`;
  const { events: list } = await api("/api/admin/events");
  el.innerHTML = `
    <p class="hint">Each page gets its own link to send to a sorority, building or host. Its time is blocked on your public calendar, plus travel before and after.</p>
    <p><button class="btn btn-dark" data-new>New private page</button></p>
    <div id="event-form"></div>
    ${list.length ? list.map(e => `
      <div class="admin-appt${e.active ? "" : " status-cancelled"}">
        <div class="when">${new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric" }).format(new Date(e.starts_at))}</div>
        <div class="what">
          <strong>${esc(e.title)}</strong> &middot; ${KINDS[e.kind] || esc(e.kind)}${e.active ? "" : " &middot; off"}
          <br>${fmtTime(e.starts_at)} to ${fmtTime(e.ends_at)} &middot; ${e.slot_min}-min spots &middot; ${money(e.price_cents)} &middot; ${e.booked} booked
          <br><a href="/e/${esc(e.slug)}" target="_blank">${esc(location.origin)}/e/${esc(e.slug)}</a>${e.series ? `<br>Shared link (QR): <a href="/e/${esc(e.series)}" target="_blank">${esc(location.origin)}/e/${esc(e.series)}</a>` : ""}
          <div class="actions"><button class="link-btn" data-copy="${esc(e.slug)}">Copy link</button> <button class="link-btn" data-edit="${e.id}">Edit</button> <button class="link-btn" data-dup="${e.id}">Add another date</button>${e.booked ? "" : ` <button class="link-btn" data-del="${e.id}">Delete</button>`}</div>
        </div>
      </div>`).join("") : `<p>No private pages yet.</p>`}`;
  const formBox = $("#event-form", el);
  $("[data-new]", el).addEventListener("click", () => eventForm(formBox, null, () => events(el)));
  $$("[data-edit]", el).forEach(b => b.addEventListener("click", () => eventForm(formBox, list.find(e => String(e.id) === b.dataset.edit), () => events(el))));
  $$("[data-dup]", el).forEach(b => b.addEventListener("click", () => {
    const src = list.find(e => String(e.id) === b.dataset.dup);
    eventForm(formBox, null, () => events(el), { ...src, slug: "", date: "", active: true });
  }));
  $$("[data-copy]", el).forEach(b => b.addEventListener("click", async () => {
    const url = `${location.origin}/e/${b.dataset.copy}`;
    try { await navigator.clipboard.writeText(url); b.textContent = "Copied"; } catch { prompt("Copy this link:", url); }
  }));
  $$("[data-del]", el).forEach(b => b.addEventListener("click", async () => {
    if (!confirm("Delete this page? This can't be undone.")) return;
    try { await api(`/api/admin/events/${b.dataset.del}`, { method: "DELETE" }); events(el); } catch (err) { alert(err.message); }
  }));
}

const PRESETS = {
  sorority: { slot_min: 15, gap_min: 0, capacity_per_slot: 1, price: 65, needs_unit: false },
  residence: { slot_min: 25, gap_min: 5, capacity_per_slot: 1, price: 120, needs_unit: true },
  event: { slot_min: 30, gap_min: 0, capacity_per_slot: 1, price: 150, needs_unit: false },
};

function eventForm(box, e, done, copy) {
  const v = e || copy || { kind: "sorority", ...PRESETS.sorority, start: "10:00", end: "16:00", pad_before_min: 30, pad_after_min: 30, active: true };
  box.innerHTML = `
    <form class="form panel" novalidate>
      <h2 class="step-title">${e ? "Edit page" : copy ? "Add another date" : "New private page"}</h2>
      <label>Type<select name="kind">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}" ${v.kind === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label>Name (shown on the page)<input name="title" value="${esc(v.title || "")}" placeholder="Kappa Kappa Gamma at SMU" required></label>
      <label>Link name <small>(sundewgroup.com/e/…; leave blank to use the name)</small><input name="slug" value="${esc(v.slug || "")}" placeholder="kappa-dec-4"></label>
      <div class="row"><label>Date<input name="date" type="date" value="${esc(v.date || "")}" required></label><label>Location<input name="location" value="${esc(v.location || "")}" placeholder="Chapter house, 3110 Daniel Ave"></label></div>
      <div class="row"><label>Start time<input name="start" type="time" value="${esc(v.start)}" required></label><label>End time<input name="end" type="time" value="${esc(v.end)}" required></label></div>
      <div class="row"><label>Minutes per spot<input name="slot_min" type="number" min="5" value="${v.slot_min}"></label><label>Minutes between spots<input name="gap_min" type="number" min="0" value="${v.gap_min}"></label></div>
      <div class="row"><label>People per spot<input name="capacity_per_slot" type="number" min="1" value="${v.capacity_per_slot}"></label><label>Price per tan ($)<input name="price" inputmode="decimal" value="${v.price}"></label></div>
      <div class="row"><label>Travel before (min)<input name="pad_before_min" type="number" min="0" value="${v.pad_before_min}"></label><label>Travel after (min)<input name="pad_after_min" type="number" min="0" value="${v.pad_after_min}"></label></div>
      <div class="row"><label>Price for two neighbors ($) <small>(optional, booked back to back)</small><input name="pair_price" inputmode="decimal" value="${esc(String(v.pair_price ?? ""))}" placeholder="170"></label><label>Shared link <small>(optional: dates with the same name share one link, e.g. for a QR code)</small><input name="series" value="${esc(v.series || "")}" placeholder="cortland-residents"></label></div>
      <label>Note on the page <small>(optional)</small><textarea name="description" rows="3">${esc(v.description || "")}</textarea></label>
      <label class="check"><input type="checkbox" name="needs_unit" ${v.needs_unit ? "checked" : ""}> Ask for an apartment number</label>
      <label class="check"><input type="checkbox" name="active" ${v.active ? "checked" : ""}> Page is on (people can book)</label>
      <div><button class="btn btn-dark" type="submit">${e ? "Save changes" : "Create page"}</button> <button class="link-btn" type="button" data-close>Close</button></div>
      <p class="status" role="status"></p>
    </form>`;
  const f = $("form", box), st = $(".status", box);
  if (!e && !copy) f.kind.addEventListener("change", () => {
    const p = PRESETS[f.kind.value];
    for (const [k, val] of Object.entries(p)) { if (f[k].type === "checkbox") f[k].checked = val; else f[k].value = val; }
  });
  $("[data-close]", f).addEventListener("click", () => { box.innerHTML = ""; });
  f.addEventListener("submit", async ev => {
    ev.preventDefault(); st.textContent = "Saving…";
    try {
      const r = await api(e ? `/api/admin/events/${e.id}` : "/api/admin/events", { method: e ? "PUT" : "POST", body: formData(f) });
      box.innerHTML = `<p class="panel">Saved. Booking link: <a href="/e/${esc(r.slug)}" target="_blank">${esc(location.origin)}/e/${esc(r.slug)}</a></p>`;
      setTimeout(done, 1500);
    } catch (err) { st.textContent = err.message; }
  });
  f.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------- services, hours and time off ----------
async function settings(el) {
  el.innerHTML = `<p class="hint">Loading…</p>`;
  const s = await api("/api/admin/settings");
  const open = Object.fromEntries(s.hours.map(h => [h.weekday, h]));
  el.innerHTML = `
    <form class="form" id="svc-form" novalidate>
      <h2 class="step-title">Home-visit services</h2>
      ${s.services.map(v => `
        <fieldset class="panel" data-id="${esc(v.id)}">
          <label>Name<input name="name" value="${esc(v.name)}"></label>
          <label>Description<input name="description" value="${esc(v.description || "")}"></label>
          <div class="row"><label>Price ($)<input name="price" inputmode="decimal" value="${v.price}"></label><label>Length (min)<input name="duration_min" type="number" value="${v.duration_min}"></label></div>
          <div class="row"><label>Travel before (min)<input name="pad_before_min" type="number" value="${v.pad_before_min}"></label><label>Travel after (min)<input name="pad_after_min" type="number" value="${v.pad_after_min}"></label></div>
          <label class="check"><input type="checkbox" name="active" ${v.active ? "checked" : ""}> Bookable</label>
        </fieldset>`).join("")}
      <h2 class="step-title">Weekly hours <small>(when home visits can start)</small></h2>
      <div class="hours">${DAYS.map((d, i) => `
        <div class="hour-row" data-wd="${i}">
          <label class="check"><input type="checkbox" name="open" ${open[i] ? "checked" : ""}> ${d}</label>
          <input type="time" name="start" value="${open[i]?.start || "09:00"}" aria-label="${d} start">
          <span>to</span>
          <input type="time" name="end" value="${open[i]?.end || "19:00"}" aria-label="${d} end">
        </div>`).join("")}</div>
      <button class="btn btn-dark" type="submit">Save services and hours</button>
      <p class="status" role="status"></p>
    </form>
    <form class="form" id="block-form" novalidate>
      <h2 class="step-title">Time off</h2>
      ${s.blocks.length ? s.blocks.map(b => `<div class="appt"><div>${fmtDay(b.starts_at)} ${fmtTime(b.starts_at)} to ${fmtDay(b.ends_at) === fmtDay(b.starts_at) ? "" : fmtDay(b.ends_at) + " "}${fmtTime(b.ends_at)}${b.note ? ` &middot; ${esc(b.note)}` : ""}</div><button class="link-btn" type="button" data-unblock="${b.id}">Remove</button></div>`).join("") : `<p class="hint">None coming up.</p>`}
      <div class="row"><label>From<input type="date" name="date" required></label><label>To <small>(same day if blank)</small><input type="date" name="endDate"></label></div>
      <div class="row"><label>Start time <small>(blank = all day)</small><input type="time" name="start"></label><label>End time<input type="time" name="end"></label></div>
      <label>Note <small>(only you see it)</small><input name="note" placeholder="Vacation"></label>
      <button class="btn btn-dark" type="submit">Add time off</button>
      <p class="status" role="status"></p>
    </form>`;
  const sf = $("#svc-form", el);
  sf.addEventListener("submit", async e => {
    e.preventDefault(); const st = $(".status", sf); st.textContent = "Saving…";
    const services = $$("fieldset", sf).map(fs => ({ id: fs.dataset.id, ...formData(fs) }));
    const hours = $$(".hour-row", sf).filter(r => $("[name=open]", r).checked).map(r => ({ weekday: +r.dataset.wd, start: $("[name=start]", r).value, end: $("[name=end]", r).value }));
    try { await api("/api/admin/settings", { method: "PUT", body: { services, hours } }); st.textContent = "Saved."; } catch (err) { st.textContent = err.message; }
  });
  const bf = $("#block-form", el);
  bf.addEventListener("submit", async e => {
    e.preventDefault(); const st = $(".status", bf);
    const v = formData(bf);
    if (!v.start) { v.start = "00:00"; v.end = v.end || "24:00"; }
    try { await api("/api/admin/blocks", { method: "POST", body: v }); settings(el); } catch (err) { st.textContent = err.message; }
  });
  $$("[data-unblock]", el).forEach(b => b.addEventListener("click", async () => {
    try { await api(`/api/admin/blocks?id=${b.dataset.unblock}`, { method: "DELETE" }); settings(el); } catch (err) { alert(err.message); }
  }));
}

start();
