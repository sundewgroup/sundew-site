// Sign-in with a 6-digit code sent by email, and the session cookie that follows.
// Codes and session tokens are stored only as SHA-256 hashes.

export const SESSION_COOKIE = "sundew_session";
const CODE_MINUTES = 10, MAX_ATTEMPTS = 5, SESSION_DAYS = 180;

const enc = new TextEncoder();
export async function sha256(s) {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}
function randomToken(bytes = 32) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return [...a].map(b => b.toString(16).padStart(2, "0")).join("");
}
export function randomCode() {
  // uniform 6 digits
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= 4294000000);
  return String(a[0] % 1000000).padStart(6, "0");
}
export const normEmail = e => String(e || "").trim().toLowerCase();
export const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254;

// Creates a code for this email. Returns { code } or { error }.
export async function createLoginCode(db, email, now = new Date()) {
  const recent = await db.prepare("SELECT created_at FROM login_codes WHERE email = ? AND created_at > ? ORDER BY created_at DESC")
    .bind(email, new Date(now - 3600e3).toISOString()).all();
  if (recent.results.length >= 5) return { error: "Too many codes requested. Please wait a little and try again." };
  if (recent.results[0] && now - new Date(recent.results[0].created_at) < 30e3) return { error: "We just sent a code. Please wait 30 seconds before asking for another." };
  const code = randomCode();
  await db.prepare("INSERT INTO login_codes (email, code_hash, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(email, await sha256(email + ":" + code), new Date(+now + CODE_MINUTES * 60e3).toISOString(), now.toISOString()).run();
  return { code };
}

// Checks a code. Returns true and uses it up, or false.
export async function checkLoginCode(db, email, code, now = new Date()) {
  const row = await db.prepare("SELECT * FROM login_codes WHERE email = ? AND used = 0 AND expires_at > ? ORDER BY created_at DESC LIMIT 1")
    .bind(email, now.toISOString()).first();
  if (!row || row.attempts >= MAX_ATTEMPTS) return false;
  const ok = row.code_hash === await sha256(email + ":" + String(code || "").replace(/\D/g, ""));
  await db.prepare(ok ? "UPDATE login_codes SET used = 1 WHERE id = ?" : "UPDATE login_codes SET attempts = attempts + 1 WHERE id = ?").bind(row.id).run();
  return ok;
}

export async function createSession(db, clientId, now = new Date()) {
  const token = randomToken();
  const expires = new Date(+now + SESSION_DAYS * 864e5);
  await db.prepare("INSERT INTO sessions (token_hash, client_id, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256(token), clientId, expires.toISOString()).run();
  return { token, expires };
}

export function sessionCookie(token, expires) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Expires=${expires.toUTCString()}`;
}
export const clearCookie = () => `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export function readToken(request) {
  const m = new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([a-f0-9]{64})`).exec(request.headers.get("Cookie") || "");
  return m ? m[1] : null;
}

// The signed-in client, or null.
export async function getClient(request, env) {
  const token = readToken(request);
  if (!token) return null;
  return await env.DB.prepare(`SELECT c.* FROM sessions s JOIN clients c ON c.id = s.client_id
    WHERE s.token_hash = ? AND s.expires_at > ?`).bind(await sha256(token), new Date().toISOString()).first();
}

export async function endSession(request, env) {
  const token = readToken(request);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
}

export function isAdmin(client, env) {
  if (!client || !client.email) return false;
  return (env.ADMIN_EMAILS || "").toLowerCase().split(",").map(s => s.trim()).includes(client.email.toLowerCase());
}
