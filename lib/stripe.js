// Minimal Stripe client using the REST API (no library needed on Cloudflare).
function form(obj, prefix = "", out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") form(v, key, out); else out.append(key, String(v));
  }
  return out;
}

export function stripe(env) {
  if (!env.STRIPE_SECRET_KEY) throw new Error("Stripe is not connected yet");
  async function call(method, path, body, idem) {
    const headers = { Authorization: "Bearer " + env.STRIPE_SECRET_KEY };
    if (body) headers["Content-Type"] = "application/x-www-form-urlencoded";
    if (idem) headers["Idempotency-Key"] = idem;
    const r = await fetch("https://api.stripe.com/v1" + path, { method, headers, body: body ? form(body) : undefined });
    const j = await r.json();
    if (!r.ok) { const e = new Error(j.error?.message || "Stripe error"); e.stripe = j.error; throw e; }
    return j;
  }
  return {
    createCustomer: (email, name, uid) => call("POST", "/customers", { email, name, metadata: { uid } }),
    // Stripe's current API no longer takes payment_method_types, so the intent uses automatic
    // methods without redirects; the page shows Stripe's card-only field, so clients only ever see a card form.
    createSetupIntent: customer => call("POST", "/setup_intents", { customer, usage: "off_session", automatic_payment_methods: { enabled: true, allow_redirects: "never" } }),
    getSetupIntent: id => call("GET", "/setup_intents/" + id),
    getPaymentMethod: id => call("GET", "/payment_methods/" + id),
    setDefaultPaymentMethod: (customer, pm) => call("POST", "/customers/" + customer, { invoice_settings: { default_payment_method: pm } }),
    // Gift cards: a one-time Stripe Checkout payment page.
    createCheckout: params => call("POST", "/checkout/sessions", params),
    getCheckout: id => call("GET", "/checkout/sessions/" + encodeURIComponent(id)),
    // Charge a saved card after the appointment (or a late-cancellation fee).
    charge: (customer, pm, amount, description, idem) => call("POST", "/payment_intents", {
      amount, currency: "usd", customer, payment_method: pm, off_session: true, confirm: true, description,
    }, idem),
  };
}
