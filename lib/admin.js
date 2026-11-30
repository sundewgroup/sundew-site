// Helpers for the admin screen's API.
import { localToUtc } from "./time.js";

// "14:30" -> 870 minutes after midnight (null if not a valid time)
export function hm(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || "").trim());
  if (!m || +m[2] > 59 || +m[1] > 24 || (+m[1] === 24 && +m[2] > 0)) return null;
  return +m[1] * 60 + +m[2];
}
export const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
export const int = (v, min, max, dflt) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt;
};
export const cents = v => int(Math.round(Number(v) * 100), 0, 10_000_000, null);
export const text = (v, max = 500) => String(v ?? "").trim().slice(0, max);
export const slugify = s => text(s, 80).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

// Local date + "HH:MM" -> UTC ISO string
export function localIso(date, time) {
  const m = hm(time);
  if (!validDate(date) || m === null) return null;
  return localToUtc(date, m).toISOString();
}
