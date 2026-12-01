// Database tables. Created automatically on first use (see functions/api/_middleware.js).
// Statements are separated by semicolons; keep semicolons out of text values.
export const SCHEMA = `
-- Sundew booking database (Cloudflare D1 / SQLite). Times are UTC ISO strings.

CREATE TABLE IF NOT EXISTS services (            -- bookable appointment types on the public site
  id TEXT PRIMARY KEY,                           -- e.g. 'signature'
  name TEXT NOT NULL,
  description TEXT,
  duration_min INTEGER NOT NULL,
  pad_before_min INTEGER NOT NULL DEFAULT 0,     -- travel/setup blocked before
  pad_after_min INTEGER NOT NULL DEFAULT 0,      -- travel/cleanup blocked after
  price_cents INTEGER NOT NULL,
  needs_address INTEGER NOT NULL DEFAULT 1,
  public INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS hours (               -- weekly hours when public services can start
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  weekday INTEGER NOT NULL,                      -- 0 = Sunday
  start_min INTEGER NOT NULL,                    -- minutes after local midnight
  end_min INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS blocks (              -- time off
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  note TEXT
);

CREATE TABLE IF NOT EXISTS events (              -- private booking pages: sorority days, apartment evenings
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'event',            -- 'sorority' | 'residence' | 'event'
  location TEXT,
  description TEXT,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  slot_min INTEGER NOT NULL,
  gap_min INTEGER NOT NULL DEFAULT 0,
  capacity_per_slot INTEGER NOT NULL DEFAULT 1,
  price_cents INTEGER NOT NULL,
  pad_before_min INTEGER NOT NULL DEFAULT 30,
  pad_after_min INTEGER NOT NULL DEFAULT 30,
  needs_unit INTEGER NOT NULL DEFAULT 0,         -- ask for apartment number
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid TEXT NOT NULL UNIQUE,                      -- 'email:' + email address
  email TEXT NOT NULL,
  name TEXT,
  phone TEXT,
  stripe_customer TEXT,
  payment_method TEXT,
  card_brand TEXT,
  card_last4 TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS clients_email ON clients(email);

CREATE TABLE IF NOT EXISTS login_codes (         -- 6-digit sign-in codes, stored hashed
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS login_codes_email ON login_codes(email, created_at);

CREATE TABLE IF NOT EXISTS sessions (            -- signed-in devices, token stored hashed
  token_hash TEXT PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id),
  service_id TEXT REFERENCES services(id),
  event_id INTEGER REFERENCES events(id),
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  block_start TEXT NOT NULL,
  block_end TEXT NOT NULL,
  address TEXT,
  notes TEXT,
  price_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'booked',         -- booked | cancelled | completed | no_show
  payment_intent TEXT,
  paid_cents INTEGER NOT NULL DEFAULT 0,
  reminder_sent_at TEXT,                         -- day-before reminder email sent
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS bookings_time ON bookings(block_start, block_end);
CREATE INDEX IF NOT EXISTS bookings_client ON bookings(client_id);
CREATE INDEX IF NOT EXISTS bookings_event ON bookings(event_id, starts_at);

CREATE TABLE IF NOT EXISTS shades (              -- custom shade recorded after each tan
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id),
  booking_id INTEGER REFERENCES bookings(id),
  shade TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS messages (           -- contact form inquiries (also emailed to business@)
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  topic TEXT,
  event_date TEXT,
  message TEXT NOT NULL,
  ip_hash TEXT,
  emailed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS messages_ip ON messages(ip_hash, created_at);

CREATE TABLE IF NOT EXISTS gift_cards (           -- bought on /gift through Stripe Checkout
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE,                               -- set once payment is confirmed, e.g. GLOW-7K2M-Q9TD
  amount_cents INTEGER NOT NULL,
  balance_cents INTEGER NOT NULL DEFAULT 0,
  buyer_name TEXT, buyer_email TEXT NOT NULL,
  to_name TEXT, to_email TEXT, message TEXT,
  checkout_session TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',         -- pending, active
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Starting services, matching the current website. Amanda can change them in the admin screen.
INSERT OR IGNORE INTO services (id, name, description, duration_min, pad_before_min, pad_after_min, price_cents, needs_address, public, sort) VALUES
 ('signature', 'The Sundew Signature', 'Our custom airbrush spray tan in the comfort of your own home.', 60, 30, 30, 15000, 1, 1, 1),
 ('bridal', 'Bridal: trial and wedding tan', 'Your trial tan. We book your wedding tan with you afterwards.', 60, 30, 30, 27500, 1, 1, 2);

-- Starting hours (confirmed by Amanda Nov 30): Tue to Sat, 9 AM to 7 PM. Change them in the admin screen.
INSERT INTO hours (weekday, start_min, end_min)
 SELECT d, 540, 1140 FROM (SELECT 2 AS d UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6)
 WHERE NOT EXISTS (SELECT 1 FROM hours);
`;

// Columns added after the first launch. Each runs once; "duplicate column" errors are ignored.
export const MIGRATIONS = [
  "ALTER TABLE bookings ADD COLUMN reminder_sent_at TEXT",
  // Group bookings: price and duration_min are per guest when max_guests > 1.
  "ALTER TABLE services ADD COLUMN min_guests INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE services ADD COLUMN max_guests INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE bookings ADD COLUMN guests INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE bookings ADD COLUMN gift_code TEXT",
  "ALTER TABLE bookings ADD COLUMN gift_cents INTEGER NOT NULL DEFAULT 0",
  `INSERT OR IGNORE INTO services (id, name, description, duration_min, pad_before_min, pad_after_min, price_cents, needs_address, public, sort, min_guests, max_guests)
   VALUES ('party', 'The Party', 'Bridal parties, bachelorettes and girls'' nights, tanned back to back at your place. Four guests or more.', 20, 30, 30, 11500, 1, 1, 3, 4, 12)`,
  // Resident evenings: several dated pages share one evergreen link (/e/<series>), e.g. the Cortland QR code.
  "ALTER TABLE events ADD COLUMN series TEXT",
  "ALTER TABLE events ADD COLUMN pair_price_cents INTEGER",
  // Turned-off template so the Cortland QR link works before the first evening is opened. Copy it in the admin screen.
  `INSERT OR IGNORE INTO events (slug, title, kind, location, description, starts_at, ends_at, slot_min, gap_min, capacity_per_slot, price_cents, pad_before_min, pad_after_min, needs_unit, active, series, pair_price_cents)
   VALUES ('cortland-template', 'Cortland West Village resident evening', 'residence', 'Cortland West Village', 'Resident rate: $95 a tan, or $85 each when you book with a neighbor. Twenty minutes, in your own apartment.', '2026-12-03T23:00:00.000Z', '2026-12-04T03:00:00.000Z', 20, 0, 1, 9500, 30, 30, 1, 0, 'cortland-residents', 17000)`,
  // Dec 1: Cortland resident rate $85, 25-minute spots (last one starts 8:30, done 8:55). Guarded so later admin edits stick.
  `UPDATE events SET slot_min = 25, price_cents = 8500, pair_price_cents = 17000,
     description = 'Resident rate: $85 a tan, in your own apartment. Booking with a neighbor? Choose two spots back to back.'
   WHERE slug = 'cortland-template' AND slot_min = 20 AND price_cents = 9500`,
  // Thursday evenings are kept for residents: public appointments on Thursdays finish by 5 PM. Guarded the same way.
  "UPDATE hours SET end_min = 1020 WHERE weekday = 4 AND end_min = 1140",
];

// The price and appointment length for a booking with this many guests.
export function forGuests(service, guests) {
  const g = Math.max(1, Math.round(Number(guests) || 1));
  return { ...service, duration_min: service.duration_min * g, price_cents: service.price_cents * g };
}

export function statements() {
  return SCHEMA.split(";").map(s => s.replace(/^\s*--.*$/gm, "").trim()).filter(Boolean);
}
