// Gift cards: codes, lookup and emails.
import { sendEmail, layout, esc } from "./email.js";

const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L
export function newCode() {
  const b = crypto.getRandomValues(new Uint8Array(8));
  const s = Array.from(b, x => ALPHA[x % ALPHA.length]).join("");
  return `GLOW-${s.slice(0, 4)}-${s.slice(4)}`;
}
export const cleanCode = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^GLOW/, "").replace(/^(.{4})(.{4})$/, "GLOW-$1-$2");

export async function findCard(db, code) {
  const c = cleanCode(code);
  if (!/^GLOW-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(c)) return null;
  return db.prepare("SELECT * FROM gift_cards WHERE code = ? AND status = 'active'").bind(c).first();
}

const money = c => "$" + (c / 100).toFixed(c % 100 ? 2 : 0);
const p = s => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5">${s}</p>`;

export function giftEmail(g, site, forRecipient) {
  const from = g.buyer_name ? esc(g.buyer_name) : "Someone";
  const lead = forRecipient ? `${from} sent you a Sundew gift card: a private airbrush tan, brought to your door in Dallas.` : `Thank you. Here is your Sundew gift card${g.to_name ? ` for ${esc(g.to_name)}` : ""}. Forward this email or share the code.`;
  return {
    subject: forRecipient ? `${g.buyer_name || "Someone"} sent you a Sundew gift card` : `Your Sundew gift card (${money(g.amount_cents)})`,
    text: `${lead.replace(/<[^>]+>/g, "")}\n\nGift card: ${money(g.amount_cents)}\nCode: ${g.code}${g.message ? `\n\n"${g.message}"` : ""}\n\nTo use it, book at ${site}/book and enter the code when you confirm. The balance comes off the total after the appointment. Gift cards don't expire.\n\nSundew\nText us: (972) 677-9076`,
    html: layout(p(lead) +
      `<table role="presentation" width="100%" style="border-top:1px solid #1e1611;border-bottom:1px solid #1e1611;margin:6px 0 18px"><tr><td style="padding:16px 0;text-align:center">
<p style="margin:0 0 6px;font-size:14px;color:#6b5d52">Sundew gift card &middot; ${money(g.amount_cents)}</p>
<p style="margin:0;font-size:28px;letter-spacing:.12em;font-family:Menlo,Consolas,monospace">${esc(g.code)}</p></td></tr></table>` +
      (g.message ? p(`<em>&ldquo;${esc(g.message)}&rdquo;</em>${g.buyer_name ? `<br>&mdash; ${esc(g.buyer_name)}` : ""}`) : "") +
      p(`To use it, book at <a href="${esc(site)}/book" style="color:#a0603a">sundewgroup.com/book</a> and enter the code when you confirm. The balance comes off the total after the appointment. Gift cards don't expire.`)),
  };
}

export async function sendGiftEmails(env, g, site) {
  await sendEmail(env, { to: g.buyer_email, ...giftEmail(g, site, false) });
  if (g.to_email && g.to_email.toLowerCase() !== g.buyer_email.toLowerCase()) await sendEmail(env, { to: g.to_email, ...giftEmail(g, site, true), replyTo: g.buyer_email });
}
