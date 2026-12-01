// Client emails about appointments: confirmation, reminder, thank-you and cancellation.
// Texts (Twilio) will be added here once the Twilio account is set up.
import { sendEmail, layout, esc } from "./email.js";
import { TZ } from "./time.js";

const when = iso => new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const money = c => "$" + (c / 100).toFixed(c % 100 ? 2 : 0);
const first = name => String(name || "").trim().split(/\s+/)[0] || "there";
const p = s => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5">${s}</p>`;
const small = s => `<p style="margin:0 0 12px;font-size:14px;line-height:1.5;color:#555">${s}</p>`;
const btn = (href, label) => `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:#000;color:#fff;text-decoration:none;padding:12px 20px;font-size:15px">${esc(label)}</a></p>`;
const box = lines => `<table role="presentation" width="100%" style="border-top:1px solid #000;border-bottom:1px solid #000;margin:6px 0 18px"><tr><td style="padding:12px 0;font-size:16px;line-height:1.6">${lines.filter(Boolean).join("<br>")}</td></tr></table>`;

const PREP = "Before your tan: shave and exfoliate the night before, arrive with clean skin (no lotion, deodorant or makeup), and have something loose and dark to change into.";
const AFTER = "Aftercare: rinse after 2 to 8 hours (as advised at your appointment) with lukewarm water only, no soap. Pat dry, wear loose clothes, and moisturize daily to keep your glow even.";

// Loads one booking with its client and title.
export async function loadBooking(db, id) {
  return db.prepare(`SELECT b.*, c.name, c.email, c.phone, c.card_brand, c.card_last4,
      COALESCE(s.name, e.title) AS title, e.location AS event_location
    FROM bookings b JOIN clients c ON c.id = b.client_id
    LEFT JOIN services s ON s.id = b.service_id LEFT JOIN events e ON e.id = b.event_id WHERE b.id = ?`).bind(id).first();
}

export function confirmationEmail(b, site) {
  const details = box([`<strong>${esc(b.title)}</strong>`, esc(when(b.starts_at)), b.address && esc(b.address), `${money(b.price_cents)}, charged after your appointment${b.card_last4 ? ` to your ${esc(b.card_brand)} ending ${esc(b.card_last4)}` : ""}`]);
  return {
    subject: `You're booked: ${when(b.starts_at)}`,
    text: `Hi ${first(b.name)},\n\nYou're booked with Sundew.\n\n${b.title}\n${when(b.starts_at)}\n${b.address || ""}\n${money(b.price_cents)}, charged after your appointment.\n\n${PREP}\n\nNeed to cancel? Do it from your account at least 12 hours ahead to avoid the $40 late-cancellation fee: ${site}/account\n\nSundew\nText us: (972) 677-9076`,
    html: layout(p(`Hi ${esc(first(b.name))},`) + p("You're booked with Sundew.") + details + small(esc(PREP)) +
      btn(site + "/account", "View or cancel") + small("Please cancel at least 12 hours ahead to avoid the $40 late-cancellation fee. Questions? Reply to this email or text (972) 677-9076.")),
  };
}

export function reminderEmail(b, site) {
  return {
    subject: `Reminder: your Sundew tan ${when(b.starts_at)}`,
    text: `Hi ${first(b.name)},\n\nA reminder of your Sundew appointment:\n\n${b.title}\n${when(b.starts_at)}\n${b.address || ""}\n\n${PREP}\n\nIf you need to cancel, please do it from your account now: ${site}/account (inside 12 hours the $40 fee applies).\n\nSundew\nText us: (972) 677-9076`,
    html: layout(p(`Hi ${esc(first(b.name))},`) + p("A reminder of your Sundew appointment:") +
      box([`<strong>${esc(b.title)}</strong>`, esc(when(b.starts_at)), b.address && esc(b.address)]) + small(esc(PREP)) +
      btn(site + "/account", "View appointment") + small("If plans change, please cancel from your account. Inside 12 hours the $40 late-cancellation fee applies.")),
  };
}

const REVIEW = "Loving your glow? Reply with a photo or tag @sundewdallas. With your OK, we'd love to share it, and a quick review helps other Dallas girls find us.";
const paidLine = b => {
  const gift = b.gift_cents || 0, card = b.paid_cents - gift;
  const to = b.card_last4 ? ` to your ${b.card_brand} ending ${b.card_last4}` : "";
  return gift ? `Gift card: ${money(gift)}.${card > 0 ? ` Charged${to}: ${money(card)}.` : ""}` : `Charged: ${money(b.paid_cents)}${to}.`;
};

export function thankYouEmail(b, site, shade) {
  return {
    subject: "Thank you for tanning with Sundew",
    text: `Hi ${first(b.name)},\n\nThank you for your appointment today.${shade ? `\n\nYour custom shade: ${shade}. It's saved in your account for next time.` : ""}${b.paid_cents ? `\n\n${paidLine(b)}` : ""}\n\n${AFTER}\n\n${REVIEW}\n\nBook your next tan: ${site}/book\n\nSundew\nText us: (972) 677-9076`,
    html: layout(p(`Hi ${esc(first(b.name))},`) + p("Thank you for your appointment today.") +
      (shade ? box([`Your custom shade: <strong>${esc(shade)}</strong>`, "Saved in your account so next time starts where this one left off."]) : "") +
      (b.paid_cents ? small(esc(paidLine(b))) : "") +
      small(esc(AFTER)) + p(esc(REVIEW)) + btn(site + "/book", "Book your next tan")),
  };
}

export function cancelledEmail(b, site, { late, bySundew } = {}) {
  const msg = bySundew ? "Sundew has cancelled your appointment. We're sorry for the change; we'll be in touch to find another time."
    : late ? "Your appointment is cancelled. Because it was inside 12 hours, the $40 late-cancellation fee may apply (see our Terms)."
    : "Your appointment is cancelled. Nothing is charged.";
  return {
    subject: "Your Sundew appointment is cancelled",
    text: `Hi ${first(b.name)},\n\n${msg}\n\n${b.title}\n${when(b.starts_at)}\n\nBook another time: ${site}/book\n\nSundew\nText us: (972) 677-9076`,
    html: layout(p(`Hi ${esc(first(b.name))},`) + p(esc(msg)) + box([esc(b.title), esc(when(b.starts_at))]) + btn(site + "/book", "Book another time")),
  };
}

// Sends one of the emails above for a booking. Never throws: a failed email must not undo a booking.
export async function notify(env, bookingId, kind, site, extra = {}) {
  try {
    const b = await loadBooking(env.DB, bookingId);
    if (!b || !env.RESEND_API_KEY) return false;
    const msg = kind === "confirmation" ? confirmationEmail(b, site)
      : kind === "reminder" ? reminderEmail(b, site)
      : kind === "thanks" ? thankYouEmail(b, site, extra.shade)
      : cancelledEmail(b, site, extra);
    await sendEmail(env, { to: b.email, ...msg });
    return true;
  } catch (e) {
    console.log("email failed", kind, bookingId, e.message);
    return false;
  }
}

// The site address for links in emails (the live domain once launched, otherwise wherever the request came from).
export const siteOf = (request, env) => env.SITE_URL || new URL(request.url).origin;

// Runs a promise after the response when Cloudflare allows it (waitUntil), otherwise waits for it.
export async function later(ctx, promise) {
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(promise); else await promise;
}
