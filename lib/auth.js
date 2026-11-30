// Verifies Firebase sign-in tokens without any library, using Google's public keys.
const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
let cache = { keys: null, until: 0 };

function b64urlToBytes(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}
const decodeJson = s => JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));

async function keys() {
  if (cache.keys && Date.now() < cache.until) return cache.keys;
  const r = await fetch(JWKS_URL);
  if (!r.ok) throw new Error("could not load sign-in keys");
  const max = /max-age=(\d+)/.exec(r.headers.get("cache-control") || "");
  cache = { keys: (await r.json()).keys, until: Date.now() + (max ? +max[1] * 1000 : 3600e3) };
  return cache.keys;
}

// Returns { uid, email, emailVerified } or throws.
export async function verifyIdToken(token, projectId) {
  const [h, p, s] = (token || "").split(".");
  if (!s) throw new Error("missing token");
  const header = decodeJson(h), payload = decodeJson(p);
  if (header.alg !== "RS256") throw new Error("bad token");
  const jwk = (await keys()).find(k => k.kid === header.kid);
  if (!jwk) throw new Error("unknown key");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(s), new TextEncoder().encode(h + "." + p));
  if (!ok) throw new Error("bad signature");
  const now = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId || payload.iss !== "https://securetoken.google.com/" + projectId) throw new Error("wrong project");
  if (payload.exp < now || payload.iat > now + 300 || !payload.sub) throw new Error("expired");
  return { uid: payload.sub, email: payload.email, emailVerified: !!payload.email_verified };
}

export async function getUser(request, env) {
  const m = /^Bearer (.+)$/.exec(request.headers.get("Authorization") || "");
  if (!m) return null;
  try { return await verifyIdToken(m[1], env.FIREBASE_PROJECT_ID); } catch { return null; }
}

export function isAdmin(user, env) {
  if (!user || !user.email || !user.emailVerified) return false;
  return (env.ADMIN_EMAILS || "").toLowerCase().split(",").map(s => s.trim()).includes(user.email.toLowerCase());
}
