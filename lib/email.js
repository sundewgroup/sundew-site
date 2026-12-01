// Sends email through Resend's API (free plan: 3,000 a month, 100 a day).
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export async function sendEmail(env, { to, subject, text, html, replyTo }) {
  if (!env.RESEND_API_KEY) throw new Error("Email isn't connected yet.");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.EMAIL_FROM || "Sundew <bookings@sundewgroup.com>",
      reply_to: replyTo || env.EMAIL_REPLY_TO || "hello@sundewgroup.com",
      to: [to], subject, text, html,
    }),
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new Error("We couldn't send the email" + (j.message ? ": " + j.message : "."));
  }
}

export function layout(inner) {
  return `<!DOCTYPE html><html><body style="margin:0;background:#f5f5f5;font-family:Georgia,'Times New Roman',serif;color:#000">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fff">
<tr><td style="background:#1e1611;color:#f4eee6;padding:20px 28px;font-size:24px;letter-spacing:-.01em">sundew</td></tr>
<tr><td style="padding:28px">${inner}</td></tr>
<tr><td style="padding:0 28px 24px;font-size:12px;color:#666">Sundew &middot; Private airbrush tanning, Dallas &middot; <a href="sms:+19726779076" style="color:#666">Text (972) 677-9076</a> &middot; <a href="https://www.sundewgroup.com" style="color:#666">sundewgroup.com</a></td></tr>
</table></td></tr></table></body></html>`;
}

export function codeEmail(code) {
  return {
    subject: `${code} is your Sundew code`,
    text: `Your Sundew sign-in code is ${code}\n\nIt expires in 10 minutes. If you didn't ask for it, you can ignore this email.`,
    html: layout(`<p style="margin:0 0 12px;font-size:16px">Your sign-in code:</p>
<p style="margin:0 0 20px;font-size:36px;letter-spacing:.25em;font-family:Menlo,Consolas,monospace">${esc(code)}</p>
<p style="margin:0;font-size:14px;color:#555">It expires in 10 minutes. If you didn't ask for it, you can ignore this email.</p>`),
  };
}
