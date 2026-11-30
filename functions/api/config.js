// Public settings the browser needs (none of these are secret).
import { json } from "../../lib/http.js";

export const onRequestGet = ({ env }) => json({
  firebase: env.FIREBASE_API_KEY ? {
    apiKey: env.FIREBASE_API_KEY,
    authDomain: env.FIREBASE_AUTH_DOMAIN || `${env.FIREBASE_PROJECT_ID}.firebaseapp.com`,
    projectId: env.FIREBASE_PROJECT_ID,
  } : null,
  stripeKey: env.STRIPE_PUBLISHABLE_KEY || null,
  timezone: "America/Chicago",
});
