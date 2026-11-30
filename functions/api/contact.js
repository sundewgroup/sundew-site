// POST /api/contact -> the website's inquiry form. Saves the message and emails it to business@ (reply goes to the sender).
// Accepts form data or JSON: first, last, email, phone, topic, date, message (+ hidden "company" spam trap).
import { json, fail } from "../../lib/http.js";
import { sendEmail, layout, esc } from "../../lib/email.js";
import { sha256, validEmail } from "../../lib/auth.js";

const clip = (v, n) => String(v ?? "").trim().slice(0, n);

export async function onRequestPost({ request, env }) {
  let d = {};
  const type = request.headers.get("Content-Type") || "";
  try {
    if (type.includes("application/json")) d = await request.json();
    else d = Object.fromEntries(await request.formData());
  } catch { return fail("Please fill in the form."); }

  if (clip(d.company, 200)) return json({ ok: true });          // spam trap: pretend it worked
  const name = clip(`${clip(d.first, 60)} ${clip(d.last, 60)}`, 120);
  const email = clip(d.email, 254).toLowerCase();
  const message = clip(d.message, 5000);
  const topic = clip(d.topic, 80), phone = clip(d.phone, 30), date = clip(d.date, 20);
  if (!clip(d.first, 60) || !validEmail(email) || message.length < 2 || !topic)
    return fail("Please fill in your name, email, message and what we can help with.");

  // At most 5 messages an hour from one connection.
  const ipHash = await sha256("contact:" + (request.headers.get("CF-Connecting-IP") || "unknown"));
  const since = new Date(Date.now() - 36e5).toISOString();
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM messages WHERE ip_hash = ? AND created_at > ?").bind(ipHash, since).first();
  if (n >= 5) return fail("Too many messages. Please email business@sundewgroup.com.", 429);

  const r = await env.DB.prepare("INSERT INTO messages (name, email, phone, topic, event_date, message, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(name, email, phone || null, topic, date || null, message, ipHash).run();

  const rows = [["Name", name], ["Email", email], ["Phone", phone], ["Help with", topic], ["Event or wedding date", date]].filter(x => x[1]);
  try {
    await sendEmail(env, {
      to: env.CONTACT_TO || env.EMAIL_REPLY_TO || "business@sundewgroup.com",
      replyTo: email,
      subject: `Website inquiry: ${topic} from ${name}`,
      text: rows.map(([k, v]) => `${k}: ${v}`).join("\n") + "\n\n" + message + "\n\n(Reply to this email to answer them directly.)",
      html: layout(`<p style="margin:0 0 14px;font-size:16px"><strong>New website inquiry</strong></p>
<table role="presentation" style="font-size:15px;line-height:1.6;margin-bottom:14px">${rows.map(([k, v]) => `<tr><td style="color:#555;padding-right:12px;vertical-align:top">${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
<p style="margin:0 0 14px;font-size:16px;line-height:1.5;white-space:pre-wrap">${esc(message)}</p>
<p style="margin:0;font-size:13px;color:#666">Reply to this email to answer them directly.</p>`),
    });
    await env.DB.prepare("UPDATE messages SET emailed = 1 WHERE id = ?").bind(r.meta.last_row_id).run();
  } catch (e) {
    console.log("contact email failed", e.message);   // the message is still saved in the database
  }
  return json({ ok: true });
}
