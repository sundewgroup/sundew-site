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
    // Cards only (US business): no foreign bank methods like BLIK or Pix.
    createSetupIntent: customer => call("POST", "/setup_intents", { customer, usage: "off_session", payment_method_types: ["card"] }),
    getSetupIntent: id => call("GET", "/setup_intents/" + id),
    getPaymentMethod: id => call("GET", "/payment_methods/" + id),
    setDefaultPaymentMethod: (customer, pm) => call("POST", "/customers/" + customer, { invoice_settings: { default_payment_method: pm } }),
    // Charge a saved card after the appointment (or a late-cancellation fee).
    charge: (customer, pm, amount, description, idem) => call("POST", "/payment_intents", {
      amount, currency: "usd", customer, payment_method: pm, off_session: true, confirm: true, description,
    }, idem),
  };
}
