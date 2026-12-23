-- Heaven Flowers database (SQLite). Applied by server/app.py at startup.
-- Every connection must run: PRAGMA foreign_keys = ON;
-- Money is stored in paise (1 rupee = 100 paise) so totals never pick up rounding errors.

-- ---------------------------------------------------------------- dashboard login (already in use)
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

-- ---------------------------------------------------------------- catalog
-- Pictures. The database itself refuses anything that is not square or is over 128 KB.
CREATE TABLE IF NOT EXISTS images (
  id         INTEGER PRIMARY KEY,
  public_id  TEXT NOT NULL UNIQUE,            -- random, used in the picture's web address
  mime_type  TEXT NOT NULL CHECK (mime_type IN ('image/webp', 'image/jpeg', 'image/png')),
  width      INTEGER NOT NULL CHECK (width BETWEEN 1 AND 4096),
  height     INTEGER NOT NULL,
  data       BLOB NOT NULL CHECK (typeof(data) = 'blob' AND length(data) BETWEEN 1 AND 131072),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (width = height)
);

CREATE TABLE IF NOT EXISTS categories (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE COLLATE NOCASE CHECK (length(trim(name)) BETWEEN 1 AND 80),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS products (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),              -- required
  image_id    INTEGER NOT NULL UNIQUE REFERENCES images(id),                           -- required, exactly one
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 2000),            -- optional
  price_paise INTEGER CHECK (price_paise > 0),                                         -- optional; empty = "Ask price"
  sku         TEXT UNIQUE COLLATE NOCASE CHECK (length(trim(sku)) BETWEEN 1 AND 40),   -- optional
  category_id INTEGER REFERENCES categories(id) ON DELETE RESTRICT,                    -- optional
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')), -- customers see active only
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS products_by_status ON products (status, created_at DESC);
CREATE INDEX IF NOT EXISTS products_by_category ON products (category_id);

-- ---------------------------------------------------------------- customer enquiries
CREATE TABLE IF NOT EXISTS enquiries (
  id            INTEGER PRIMARY KEY,
  reference     TEXT NOT NULL UNIQUE,         -- EV-2026-101
  customer_name TEXT NOT NULL CHECK (length(trim(customer_name)) BETWEEN 1 AND 80),
  phone         TEXT NOT NULL CHECK (length(trim(phone)) BETWEEN 1 AND 24),
  email         TEXT NOT NULL DEFAULT '',
  event_type    TEXT NOT NULL DEFAULT '',
  event_date    TEXT CHECK (event_date IS date(event_date)),  -- YYYY-MM-DD, or empty if not decided
  venue         TEXT NOT NULL DEFAULT '',
  notes         TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 2000),
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN
                  ('new', 'under_review', 'quotation_draft', 'quotation_sent', 'accepted', 'rejected', 'revision_requested', 'cancelled')),
  created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS enquiries_by_status ON enquiries (status, created_at DESC);

-- Names are copied in, so an old enquiry still reads correctly after a product is edited or deleted.
CREATE TABLE IF NOT EXISTS enquiry_items (
  id            INTEGER PRIMARY KEY,
  enquiry_id    INTEGER NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
  product_id    INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_name  TEXT NOT NULL,
  sku           TEXT NOT NULL DEFAULT '',
  category_name TEXT NOT NULL DEFAULT '',
  quantity      INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 9999)
);
CREATE INDEX IF NOT EXISTS enquiry_items_by_enquiry ON enquiry_items (enquiry_id);
CREATE INDEX IF NOT EXISTS enquiry_items_by_product ON enquiry_items (product_id);

-- ---------------------------------------------------------------- quotations
CREATE TABLE IF NOT EXISTS quotations (
  id              INTEGER PRIMARY KEY,
  reference       TEXT NOT NULL UNIQUE,       -- QT-2026-101
  enquiry_id      INTEGER NOT NULL UNIQUE REFERENCES enquiries(id) ON DELETE CASCADE,
  link_token      TEXT NOT NULL UNIQUE,       -- replaced on every save, so an old link stops working
  status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'accepted', 'rejected', 'revision_requested')),
  charge_paise    INTEGER NOT NULL DEFAULT 0 CHECK (charge_paise >= 0),
  discount_percent REAL NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 100),
  tax_percent     REAL NOT NULL DEFAULT 0 CHECK (tax_percent BETWEEN 0 AND 100),
  advance_percent REAL NOT NULL DEFAULT 0 CHECK (advance_percent BETWEEN 0 AND 100),
  total_paise     INTEGER NOT NULL CHECK (total_paise >= 0),
  valid_until     TEXT NOT NULL CHECK (valid_until IS date(valid_until)),
  terms           TEXT NOT NULL DEFAULT '',
  internal_notes  TEXT NOT NULL DEFAULT '',   -- never sent to customers
  responded_at    TEXT,
  created_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS quotation_items (
  id               INTEGER PRIMARY KEY,
  quotation_id     INTEGER NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  product_id       INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_name     TEXT NOT NULL,
  sku              TEXT NOT NULL DEFAULT '',
  category_name    TEXT NOT NULL DEFAULT '',
  quantity         INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 9999),
  unit_price_paise INTEGER NOT NULL CHECK (unit_price_paise >= 0)
);
CREATE INDEX IF NOT EXISTS quotation_items_by_quotation ON quotation_items (quotation_id);
CREATE INDEX IF NOT EXISTS quotation_items_by_product ON quotation_items (product_id);
