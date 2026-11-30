// Public settings the browser needs (none of these are secret).
import { json } from "../../lib/http.js";

export const onRequestGet = ({ env }) => json({
  stripeKey: env.STRIPE_PUBLISHABLE_KEY || null,
  emailReady: !!env.RESEND_API_KEY,
  timezone: "America/Chicago",
});
