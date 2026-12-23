"""Heaven Flowers catalog API (Python standard library only).

Run the server:              python3 server/app.py
Create a dashboard login:    python3 server/app.py create-user <username>
Reset a password:            python3 server/app.py set-password <username>

Environment:
  CATALOG_DB_PATH   SQLite file to use (default: .data/catalog.sqlite3)
  COOKIE_SECURE=1   Mark the session cookie Secure. Set this whenever the app is served over HTTPS.
  SESSION_DAYS      Session lifetime in days (default 7)
  ALLOWED_ORIGINS   Comma-separated public origins (e.g. https://heavenflowers.in) if a proxy rewrites Host
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from http.cookies import SimpleCookie
from contextlib import contextmanager
from pathlib import Path
from datetime import date, datetime, timedelta, timezone
from urllib.parse import unquote, urlparse
import base64
import binascii
import getpass
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import sys
import threading
import time

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = Path(os.environ.get("CATALOG_DB_PATH") or ROOT / ".data" / "catalog.sqlite3")
SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"
SEED_DIR = Path(__file__).resolve().parent / "seed"
SCHEMA_VERSION = 1

MAX_BODY = 64 * 1024
MAX_IMAGE_BYTES = 128 * 1024
MAX_PRODUCT_BODY = 256 * 1024  # a 128 KB picture grows by a third as base64
MAX_PRICE = 10_000_000  # rupees

ENQUIRY_LABELS = {"new": "New request", "under_review": "Under review", "quotation_draft": "Quotation draft",
                  "quotation_sent": "Quotation sent", "accepted": "Accepted", "rejected": "Rejected",
                  "revision_requested": "Revision requested", "cancelled": "Cancelled"}
QUOTE_LABELS = {"draft": "Quotation draft", "sent": "Quotation sent", "accepted": "Accepted",
                "rejected": "Rejected", "revision_requested": "Revision requested"}
STUDIO_STATUSES = {"Under review": "under_review", "Cancelled": "cancelled"}
QUOTE_SAVES = {"Quotation draft": "draft", "Quotation sent": "sent"}
QUOTE_RESPONSES = {"Accepted": "accepted", "Rejected": "rejected", "Revision requested": "revision_requested"}

SESSION_COOKIE = "hf_session"
SESSION_SECONDS = int(float(os.environ.get("SESSION_DAYS", "7")) * 86400)
COOKIE_SECURE = os.environ.get("COOKIE_SECURE") == "1"
# Extra origins allowed to make changes, e.g. "https://heavenflowers.in" when a reverse proxy rewrites Host.
ALLOWED_ORIGINS = [o for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]
PBKDF2_ITERATIONS = 600_000
MIN_PASSWORD_LENGTH = 10

# ---------------------------------------------------------------- storage

class BadInput(ValueError):
    """The request can't be saved as sent. The message is shown to the person who sent it."""


@contextmanager
def connect(write=False):
    """One transaction. `write` takes the lock up front, so read-then-write steps can't interleave."""
    db = sqlite3.connect(DB_PATH, timeout=10, isolation_level=None)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA foreign_keys = ON")
        db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        yield db
        db.execute("COMMIT")
    except BaseException:
        if db.in_transaction:
            db.execute("ROLLBACK")
        raise
    finally:
        db.close()


SEED_CATEGORIES = ["Wedding Decoration", "Flower Decoration", "Wedding Stage", "Mandap Decoration", "Entrance Decoration",
                   "Table Decoration", "Lighting & Props", "Corporate Events"]
SEED_PRODUCTS = [
    ("The Garden Reverie", "Wedding Stage", "WS-014", 185000, "photo-1519741497674-611481863552", "active"),
    ("Blush & Bloom Arch", "Flower Decoration", "FL-028", None, "photo-1490750967868-88aa4486c946", "active"),
    ("Ivory Mandap Classic", "Mandap Decoration", "MD-006", 240000, "photo-1519225421980-715cb0215aed", "active"),
    ("The Rosewood Table", "Table Decoration", "TB-019", 18500, "photo-1519167758481-83f550bb49b3", "active"),
    ("Petal Pathway", "Entrance Decoration", "EN-011", None, "photo-1464366400600-7168b8af9bc3", "active"),
    ("Golden Hour Lights", "Lighting & Props", "LP-031", 32000, "photo-1516450360452-9312f5e86fc7", "inactive"),
]


def init_db():
    """Creates missing tables. A database from before this version is backed up first, then given the starting catalog."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    existed = DB_PATH.exists()
    db = sqlite3.connect(DB_PATH, timeout=10, isolation_level=None)
    try:
        version = db.execute("PRAGMA user_version").fetchone()[0]
        if version > SCHEMA_VERSION:
            sys.exit("This database was made by a newer version of the app. Update the app before starting it.")
        if version == SCHEMA_VERSION:
            return
        if existed:
            backup_path = DB_PATH.with_name(f"{DB_PATH.stem}-before-v{SCHEMA_VERSION}-{datetime.now():%Y%m%d-%H%M%S}{DB_PATH.suffix}")
            backup = sqlite3.connect(backup_path)
            db.backup(backup)
            backup.close()
            print(f"Backed up the previous database to {backup_path}")
            if db.execute("SELECT 1 FROM sqlite_master WHERE name = 'app_state'").fetchone() and db.execute("SELECT 1 FROM app_state LIMIT 1").fetchone():
                sys.exit("This database holds lists saved by an older version, which can't be converted automatically. Nothing was changed.")
        db.execute("PRAGMA foreign_keys = ON")
        # executescript commits first, so the transaction has to be part of the script.
        db.executescript("BEGIN IMMEDIATE;\n" + SCHEMA_PATH.read_text(encoding="utf-8"))
        db.executemany("INSERT INTO categories (name, sort_order) VALUES (?, ?)", [(name, i) for i, name in enumerate(SEED_CATEGORIES)])
        # Oldest first, because the newest product is listed first.
        for name, category, sku, rupees_price, photo, status in reversed(SEED_PRODUCTS):
            image_id = store_image(db, (SEED_DIR / f"{photo}.jpg").read_bytes())
            db.execute("INSERT INTO products (name, image_id, price_paise, sku, category_id, status) VALUES (?, ?, ?, ?, (SELECT id FROM categories WHERE name = ?), ?)",
                       (name, image_id, None if rupees_price is None else rupees_price * 100, sku, category, status))
        db.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")
        db.execute("COMMIT")
    finally:
        db.close()


def clean(value, limit):
    return str("" if value is None else value).strip()[:limit]


def required(value, limit, label):
    text = clean(value, limit + 1)
    if not text:
        raise BadInput(f"{label} is required")
    if len(text) > limit:
        raise BadInput(f"{label} can be at most {limit} characters")
    return text


def number(value, label, low, high):
    try:
        result = float(value or 0)
    except (TypeError, ValueError):
        raise BadInput(f"{label} must be a number") from None
    if not low <= result <= high:  # also refuses NaN
        raise BadInput(f"{label} must be between {low:,} and {high:,}")
    return result


def rupees(paise):
    return None if paise is None else paise // 100 if paise % 100 == 0 else paise / 100


def iso_day(value, label):
    text = clean(value, 10)
    if not text:
        return None
    try:
        return date.fromisoformat(text).isoformat()
    except ValueError:
        raise BadInput(f"{label} is not a valid date") from None


def next_reference(db, table, prefix):
    start = f"{prefix}-{datetime.now().year}-"
    used = [int(row[0][len(start):]) for row in db.execute(f"SELECT reference FROM {table} WHERE reference LIKE ?", (start + "%",))]
    return f"{start}{max(used + [100]) + 1}"


# ---------------------------------------------------------------- pictures

def jpeg_size(data):
    """Width and height from a JPEG's own header, or None if it is not a readable JPEG."""
    if data[:3] != b"\xff\xd8\xff" or data[-2:] != b"\xff\xd9":
        return None
    position = 2
    while position + 9 <= len(data):
        if data[position] != 0xFF:
            return None
        marker = data[position + 1]
        if marker == 0xFF:  # padding
            position += 1
            continue
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            return int.from_bytes(data[position + 7:position + 9], "big"), int.from_bytes(data[position + 5:position + 7], "big")
        position += 2 + int.from_bytes(data[position + 2:position + 4], "big")
    return None


def store_image(db, data):
    if len(data) > MAX_IMAGE_BYTES:
        raise BadInput("The picture must be 128 KB or smaller")
    size = jpeg_size(data)
    if not size:
        raise BadInput("The picture must be a JPEG")
    if size[0] != size[1] or not 1 <= size[0] <= 4096:
        raise BadInput("The picture must be square (1:1)")
    return db.execute("INSERT INTO images (public_id, mime_type, width, height, data) VALUES (?, 'image/jpeg', ?, ?, ?)",
                      (secrets.token_urlsafe(16), size[0], size[1], data)).lastrowid


# ---------------------------------------------------------------- catalog

PRODUCT_QUERY = ("SELECT products.*, images.public_id, categories.name AS category FROM products JOIN images ON images.id = products.image_id "
                 "LEFT JOIN categories ON categories.id = products.category_id ")


def product_json(row):
    return {"id": row["id"], "name": row["name"], "description": row["description"], "price": rupees(row["price_paise"]),
            "sku": row["sku"] or "", "category": row["category"] or "", "image": f"/api/images/{row['public_id']}",
            "state": "Active" if row["status"] == "active" else "Inactive"}


def list_products(db, where="", values=()):
    return [product_json(row) for row in db.execute(PRODUCT_QUERY + where + " ORDER BY products.id DESC", values)]


def list_categories(db):
    return [dict(row) for row in db.execute(
        "SELECT categories.id, categories.name, count(products.id) AS count FROM categories LEFT JOIN products ON products.category_id = categories.id "
        "GROUP BY categories.id ORDER BY categories.sort_order, categories.name")]


def save_product(db, payload, product_id=None):
    current = None
    if product_id is not None:
        current = db.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        if current is None:
            return None
    name = required(payload.get("name"), 120, "Name")
    description = clean(payload.get("description"), 2001)
    if len(description) > 2000:
        raise BadInput("Description can be at most 2,000 characters")
    price = None if payload.get("price") in (None, "") else round(number(payload["price"], "Price", 0, MAX_PRICE) * 100)
    if price is not None and price < 1:
        raise BadInput("Leave the price empty to show “Ask price”, or enter more than 0")
    sku = clean(payload.get("sku"), 40) or None
    if sku and db.execute("SELECT 1 FROM products WHERE sku = ? AND id IS NOT ?", (sku, product_id)).fetchone():
        raise BadInput("That SKU is already in use")
    category_id = None
    if payload.get("category"):
        row = db.execute("SELECT id FROM categories WHERE name = ?", (clean(payload["category"], 80),)).fetchone()
        if row is None:
            raise BadInput("That category no longer exists")
        category_id = row["id"]
    status = "inactive" if payload.get("state") == "Inactive" else "active"
    image_id = current["image_id"] if current else None
    if payload.get("image"):
        try:
            image_id = store_image(db, base64.b64decode(str(payload["image"]), validate=True))
        except binascii.Error:
            raise BadInput("The picture could not be read") from None
    if image_id is None:
        raise BadInput("A picture is required")
    values = (name, image_id, description, price, sku, category_id, status)
    if current:
        db.execute("UPDATE products SET name = ?, image_id = ?, description = ?, price_paise = ?, sku = ?, category_id = ?, status = ?, "
                   "updated_at = CURRENT_TIMESTAMP WHERE id = ?", values + (product_id,))
        if image_id != current["image_id"]:
            db.execute("DELETE FROM images WHERE id = ?", (current["image_id"],))
    else:
        product_id = db.execute("INSERT INTO products (name, image_id, description, price_paise, sku, category_id, status) VALUES (?, ?, ?, ?, ?, ?, ?)", values).lastrowid
    return list_products(db, "WHERE products.id = ?", (product_id,))[0]


def delete_product(db, product_id):
    row = db.execute("SELECT image_id FROM products WHERE id = ?", (product_id,)).fetchone()
    if row is None:
        return False
    db.execute("DELETE FROM products WHERE id = ?", (product_id,))
    db.execute("DELETE FROM images WHERE id = ?", (row["image_id"],))
    return True


# ---------------------------------------------------------------- enquiries & quotations

def list_enquiries(db):
    items = {}
    for row in db.execute("SELECT enquiry_items.*, products.price_paise FROM enquiry_items LEFT JOIN products ON products.id = enquiry_items.product_id ORDER BY enquiry_items.id"):
        items.setdefault(row["enquiry_id"], []).append({"id": row["id"], "sku": row["sku"], "name": row["product_name"], "category": row["category_name"],
                                                        "quantity": row["quantity"], "catalogPrice": rupees(row["price_paise"])})
    return [{"id": row["reference"], "name": row["customer_name"], "phone": row["phone"], "email": row["email"], "event": row["event_type"] or "Celebration enquiry",
             "eventDate": row["event_date"], "venue": row["venue"], "notes": row["notes"], "status": ENQUIRY_LABELS[row["status"]],
             "submittedAt": row["created_at"].replace(" ", "T") + "Z", "items": items.get(row["id"], [])}
            for row in db.execute("SELECT * FROM enquiries ORDER BY id DESC")]


def create_enquiry(db, payload):
    name = required(payload.get("name"), 80, "Name")
    phone = required(payload.get("phone"), 24, "Phone number")
    chosen = payload.get("items")
    if not isinstance(chosen, list) or not 1 <= len(chosen) <= 200:
        raise BadInput("Choose at least one product")
    # Only ids and quantities are trusted from the customer; names come from the catalog.
    rows = {}
    for item in chosen:
        if not isinstance(item, dict) or type(item.get("id")) is not int or type(item.get("quantity")) is not int or not 1 <= item["quantity"] <= 9999:
            raise BadInput("Invalid product selection")
        product = db.execute(PRODUCT_QUERY + "WHERE products.id = ? AND products.status = 'active'", (item["id"],)).fetchone()
        if product is None:
            raise BadInput("A product you chose is no longer available. Please refresh the page.")
        rows[item["id"]] = (product["id"], product["name"], product["sku"] or "", product["category"] or "", item["quantity"])
    reference = next_reference(db, "enquiries", "EV")
    enquiry_id = db.execute("INSERT INTO enquiries (reference, customer_name, phone, email, event_type, event_date, venue, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                            (reference, name, phone, clean(payload.get("email"), 120), clean(payload.get("eventType"), 60), iso_day(payload.get("eventDate"), "Event date"),
                             clean(payload.get("venue"), 160), clean(payload.get("notes"), 2000))).lastrowid
    db.executemany("INSERT INTO enquiry_items (enquiry_id, product_id, product_name, sku, category_name, quantity) VALUES (?, ?, ?, ?, ?, ?)",
                   [(enquiry_id,) + row for row in rows.values()])
    return reference


def set_enquiry_status(db, enquiry_id, status):
    db.execute("UPDATE enquiries SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", (status, enquiry_id))


def list_quotes(db, where="", values=()):
    quotes = []
    for row in db.execute("SELECT quotations.*, enquiries.reference AS enquiry_reference, enquiries.customer_name, enquiries.event_type FROM quotations "
                          "JOIN enquiries ON enquiries.id = quotations.enquiry_id " + where + " ORDER BY quotations.id DESC", values).fetchall():
        items = [{"sku": item["sku"], "name": item["product_name"], "category": item["category_name"], "quantity": item["quantity"], "unitPrice": rupees(item["unit_price_paise"])}
                 for item in db.execute("SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY id", (row["id"],))]
        quotes.append({"id": row["reference"], "requestId": row["enquiry_reference"], "customer": row["customer_name"], "event": row["event_type"] or "Celebration enquiry",
                       "items": items, "charge": rupees(row["charge_paise"]), "discount": row["discount_percent"], "tax": row["tax_percent"], "total": rupees(row["total_paise"]),
                       "advancePercent": row["advance_percent"], "validity": row["valid_until"], "terms": row["terms"], "status": QUOTE_LABELS[row["status"]],
                       "createdAt": row["created_at"].replace(" ", "T") + "Z", "internalNotes": row["internal_notes"], "token": row["link_token"]})
    return quotes


def public_quote(quote):
    return {key: value for key, value in quote.items() if key not in ("internalNotes", "token", "createdAt")}


def save_quote(db, payload):
    """Creates or replaces the quotation for an enquiry. Each save gets a new link, so a customer can
    never accept a version they did not see. The total is always worked out here."""
    status = QUOTE_SAVES.get(payload.get("status"))
    if status is None:
        raise BadInput("Unknown quotation status")
    enquiry = db.execute("SELECT id FROM enquiries WHERE reference = ?", (clean(payload.get("requestId"), 40),)).fetchone()
    if enquiry is None:
        return None
    items = db.execute("SELECT * FROM enquiry_items WHERE enquiry_id = ? ORDER BY id", (enquiry["id"],)).fetchall()
    prices = payload.get("prices")
    if not isinstance(prices, dict):
        raise BadInput("Prices are required")
    lines, subtotal = [], 0
    for item in items:
        unit = round(number(prices.get(str(item["id"])), f"Price for {item['product_name']}", 0, MAX_PRICE) * 100)
        if status == "sent" and unit < 1:
            raise BadInput(f"Set a price for {item['product_name']} before sending")
        subtotal += unit * item["quantity"]
        lines.append((item["product_id"], item["product_name"], item["sku"], item["category_name"], item["quantity"], unit))
    charge = round(number(payload.get("charge"), "Additional charges", 0, MAX_PRICE) * 100)
    discount, tax, advance = (number(payload.get(key), label, 0, 100) for key, label in (("discount", "Discount"), ("tax", "Tax"), ("advancePercent", "Advance")))
    taxable = subtotal - round(subtotal * discount / 100) + charge
    valid_until = iso_day(payload.get("validity"), "Valid until") or (date.today() + timedelta(days=7)).isoformat()
    values = (secrets.token_urlsafe(32), status, charge, discount, tax, advance, taxable + round(taxable * tax / 100), valid_until,
              clean(payload.get("terms"), 4000), clean(payload.get("internalNotes"), 4000))
    current = db.execute("SELECT id FROM quotations WHERE enquiry_id = ?", (enquiry["id"],)).fetchone()
    if current:
        quote_id = current["id"]
        db.execute("UPDATE quotations SET link_token = ?, status = ?, charge_paise = ?, discount_percent = ?, tax_percent = ?, advance_percent = ?, total_paise = ?, "
                   "valid_until = ?, terms = ?, internal_notes = ?, responded_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?", values + (quote_id,))
        db.execute("DELETE FROM quotation_items WHERE quotation_id = ?", (quote_id,))
    else:
        quote_id = db.execute("INSERT INTO quotations (reference, enquiry_id, link_token, status, charge_paise, discount_percent, tax_percent, advance_percent, total_paise, "
                              "valid_until, terms, internal_notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                              (next_reference(db, "quotations", "QT"), enquiry["id"]) + values).lastrowid
    db.executemany("INSERT INTO quotation_items (quotation_id, product_id, product_name, sku, category_name, quantity, unit_price_paise) VALUES (?, ?, ?, ?, ?, ?, ?)",
                   [(quote_id,) + line for line in lines])
    set_enquiry_status(db, enquiry["id"], "quotation_draft" if status == "draft" else "quotation_sent")
    return list_quotes(db, "WHERE quotations.id = ?", (quote_id,))[0]


def respond_to_quote(db, token, status):
    row = db.execute("SELECT id, enquiry_id FROM quotations WHERE link_token = ? AND status != 'draft'", (token,)).fetchone()
    if row is None:
        return None
    db.execute("UPDATE quotations SET status = ?, responded_at = CURRENT_TIMESTAMP WHERE id = ?", (status, row["id"]))
    set_enquiry_status(db, row["enquiry_id"], status)
    return public_quote(list_quotes(db, "WHERE quotations.id = ?", (row["id"],))[0])


# ---------------------------------------------------------------- passwords & sessions

def hash_password(password, salt=None, iterations=PBKDF2_ITERATIONS):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), iterations).hex()
    return f"pbkdf2_sha256${iterations}${salt}${digest}"


def verify_password(password, stored):
    try:
        algorithm, iterations, salt, expected = stored.split("$")
        if algorithm != "pbkdf2_sha256":
            return False
        return hmac.compare_digest(hash_password(password, salt, int(iterations)), stored)
    except (ValueError, AttributeError):
        return False


# Used when the username does not exist, so failed logins take the same time either way.
DUMMY_HASH = hash_password(secrets.token_hex(16))


def token_digest(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


class LoginThrottle:
    """Per-username backoff. Escalating delays (capped) rather than a hard lockout,
    so a stranger guessing passwords cannot lock the owner out for long."""

    FREE_ATTEMPTS = 5
    MAX_DELAY = 15 * 60
    MAX_TRACKED = 10_000

    def __init__(self):
        self.lock = threading.Lock()
        self.state = {}

    def retry_after(self, username):
        with self.lock:
            failures, until = self.state.get(username, (0, 0.0))
            return max(0, int(until - time.time() + 0.999))

    def failed(self, username):
        with self.lock:
            failures, _ = self.state.get(username, (0, 0.0))
            failures += 1
            delay = 0 if failures < self.FREE_ATTEMPTS else min(30 * 2 ** (failures - self.FREE_ATTEMPTS), self.MAX_DELAY)
            if len(self.state) >= self.MAX_TRACKED:  # guessing random usernames must not grow memory forever
                now = time.time()
                self.state = {name: entry for name, entry in self.state.items() if entry[1] > now}
            self.state[username] = (failures, time.time() + delay)

    def succeeded(self, username):
        with self.lock:
            self.state.pop(username, None)


class RateLimit:
    """Global sliding-window limit for anonymous submissions (spam protection)."""

    def __init__(self, limit, window):
        self.limit, self.window, self.lock, self.hits = limit, window, threading.Lock(), []

    def allow(self):
        with self.lock:
            now = time.time()
            self.hits = [t for t in self.hits if now - t < self.window]
            if len(self.hits) >= self.limit:
                return False
            self.hits.append(now)
            return True


LOGIN_THROTTLE = LoginThrottle()
SUBMISSION_LIMIT = RateLimit(limit=30, window=60)


# ---------------------------------------------------------------- HTTP

class ApiHandler(BaseHTTPRequestHandler):
    def send_json(self, status, payload, headers=()):
        body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        for name, value in headers:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def read_json(self, limit=MAX_BODY):
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0 or length > limit:
            raise ValueError("Request body missing or too large")
        payload = json.loads(self.rfile.read(length))
        if not isinstance(payload, dict):
            raise ValueError("Expected a JSON object")
        return payload

    # --- CSRF: state-changing requests must be same-origin JSON.
    # A JSON body forces a CORS preflight for any cross-site page, and this server never
    # grants CORS, so browsers refuse to send it. The Origin check is defence in depth.
    def same_origin_json(self):
        if not (self.headers.get("Content-Type") or "").lower().startswith("application/json"):
            return False
        origin = self.headers.get("Origin")
        if not origin:
            return True
        origin_host = urlparse(origin).netloc.lower()
        trusted = {(self.headers.get("Host") or "").lower()}
        trusted |= {urlparse(o.strip()).netloc.lower() for o in ALLOWED_ORIGINS}
        return origin_host in trusted - {""}

    # --- sessions
    def session_token(self):
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get("Cookie") or "")
        except Exception:
            return None
        morsel = cookie.get(SESSION_COOKIE)
        return morsel.value if morsel else None

    def current_user(self):
        token = self.session_token()
        if not token:
            return None
        with connect() as db:
            row = db.execute(
                "SELECT users.id, users.username FROM sessions JOIN users ON users.id = sessions.user_id "
                "WHERE sessions.token_hash = ? AND sessions.expires_at > ?",
                (token_digest(token), int(time.time())),
            ).fetchone()
        return {"id": row[0], "username": row[1]} if row else None

    def session_cookie(self, token, max_age):
        parts = [f"{SESSION_COOKIE}={token}", "Path=/", "HttpOnly", "SameSite=Lax", f"Max-Age={max_age}"]
        if COOKIE_SECURE:
            parts.append("Secure")
        return ("Set-Cookie", "; ".join(parts))

    # --- routing
    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            return self.send_json(200, {"ok": True, "database": "sqlite"})
        if path == "/api/auth/me":
            user = self.current_user()
            return self.send_json(200, {"username": user["username"]}) if user else self.send_json(401, {"error": "Not signed in"})
        if path == "/api/public/catalog":
            with connect() as db:
                return self.send_json(200, {"products": list_products(db, "WHERE products.status = 'active'")})
        if path.startswith("/api/images/"):
            return self.send_image(path[len("/api/images/"):])
        if path.startswith("/api/public/quotations/"):
            with connect() as db:
                quote = next(iter(list_quotes(db, "WHERE quotations.link_token = ?", (unquote(path[len("/api/public/quotations/"):]),))), None)
            # Drafts are only visible to the signed-in studio, as a preview.
            if quote is None or (quote["status"] == QUOTE_LABELS["draft"] and not self.current_user()):
                return self.send_json(404, {"error": "Quotation not found"})
            return self.send_json(200, public_quote(quote))
        # Everything below requires a signed-in user.
        if not self.current_user():
            return self.send_json(401, {"error": "Sign in required"})
        if path == "/api/dashboard":
            with connect() as db:
                return self.send_json(200, {"products": list_products(db), "categories": list_categories(db), "requests": list_enquiries(db), "quotations": list_quotes(db)})
        return self.send_json(404, {"error": "Not found"})

    def send_image(self, public_id):
        with connect() as db:
            row = db.execute("SELECT mime_type, data FROM images WHERE public_id = ?", (public_id,)).fetchone()
        if row is None:
            return self.send_json(404, {"error": "Picture not found"})
        self.send_response(200)
        self.send_header("Content-Type", row["mime_type"])
        self.send_header("Content-Length", str(len(row["data"])))
        # A replaced picture gets a new address, so browsers can keep this one for good.
        self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(row["data"])

    def do_POST(self):
        self.change("POST")

    def do_PUT(self):
        self.change("PUT")

    def do_DELETE(self):
        self.change("DELETE")

    def change(self, method):
        """Shared checks for everything that changes data: same origin, a valid body, and a session unless public."""
        path = urlparse(self.path).path
        if not self.same_origin_json():
            return self.send_json(403, {"error": "Cross-origin or non-JSON request refused"})
        parts = [unquote(part) for part in path.split("/")[2:]]  # after /api/
        if not path.startswith("/api/"):
            return self.send_json(404, {"error": "Not found"})
        public = (method, parts) in (("POST", ["auth", "login"]), ("POST", ["auth", "logout"]), ("POST", ["requests"])) or (
            method == "POST" and len(parts) == 3 and parts[0] == "quotations" and parts[2] == "respond")
        if not public and not self.current_user():
            return self.send_json(401, {"error": "Sign in required"})
        try:
            payload = {} if method == "DELETE" or parts == ["auth", "logout"] else self.read_json(MAX_PRODUCT_BODY if parts[0] == "products" else MAX_BODY)
            if parts == ["auth", "login"]:
                return self.login(payload)
            if parts == ["auth", "logout"]:
                return self.logout()
            if public and parts == ["requests"] and not SUBMISSION_LIMIT.allow():
                return self.send_json(429, {"error": "Too many enquiries right now. Please try again in a minute."})
            with connect(write=True) as db:
                status, body = self.apply(db, method, parts, payload)
            return self.send_json(status, body)
        except BadInput as error:
            return self.send_json(400, {"error": str(error)})
        except (ValueError, UnicodeError):
            return self.send_json(400, {"error": "The request could not be read, or is too large"})

    def apply(self, db, method, parts, payload):
        missing = 404, {"error": "Not found"}
        record_id = int(parts[1]) if len(parts) == 2 and parts[1].isascii() and parts[1].isdigit() and len(parts[1]) < 16 else None
        if method == "POST" and parts == ["requests"]:
            return 201, {"id": create_enquiry(db, payload)}
        if method == "POST" and len(parts) == 3 and parts[0] == "quotations" and parts[2] == "respond":
            if payload.get("status") not in QUOTE_RESPONSES:
                raise BadInput("Unknown quotation response")
            quote = respond_to_quote(db, parts[1], QUOTE_RESPONSES[payload["status"]])
            return (200, quote) if quote else missing
        if method == "POST" and parts == ["quotations"]:
            quote = save_quote(db, payload)
            return (200, quote) if quote else missing
        if method == "POST" and len(parts) == 3 and parts[0] == "requests" and parts[2] == "status":
            if payload.get("status") not in STUDIO_STATUSES:
                raise BadInput("Unknown request status")
            row = db.execute("SELECT id FROM enquiries WHERE reference = ?", (parts[1],)).fetchone()
            if row is None:
                return missing
            set_enquiry_status(db, row["id"], STUDIO_STATUSES[payload["status"]])
            return 200, {"ok": True}
        if method == "POST" and parts == ["products"]:
            return 201, save_product(db, payload)
        if method == "PUT" and parts[0] == "products" and record_id is not None:
            product = save_product(db, payload, record_id)
            return (200, product) if product else missing
        if method == "DELETE" and parts[0] == "products" and record_id is not None:
            return (200, {"ok": True}) if delete_product(db, record_id) else missing
        if method == "POST" and parts == ["categories"]:
            name = required(payload.get("name"), 80, "Name")
            if db.execute("SELECT 1 FROM categories WHERE name = ?", (name,)).fetchone():
                raise BadInput("That category already exists")
            db.execute("INSERT INTO categories (name, sort_order) SELECT ?, ifnull(max(sort_order), 0) + 1 FROM categories", (name,))
            return 201, {"ok": True}
        if method == "DELETE" and parts[0] == "categories" and record_id is not None:
            if db.execute("SELECT 1 FROM products WHERE category_id = ?", (record_id,)).fetchone():
                raise BadInput("Move or delete the products in this category first")
            return (200, {"ok": True}) if db.execute("DELETE FROM categories WHERE id = ?", (record_id,)).rowcount else missing
        return missing

    # --- handlers
    def logout(self):
        token = self.session_token()
        if token:
            with connect(write=True) as db:
                db.execute("DELETE FROM sessions WHERE token_hash = ?", (token_digest(token),))
        return self.send_json(200, {"ok": True}, [self.session_cookie("", 0)])

    def login(self, payload):
        username = clean(payload.get("username"), 64).lower()
        password = str(payload.get("password") or "")[:1024]
        wait = LOGIN_THROTTLE.retry_after(username)
        if wait:
            return self.send_json(429, {"error": f"Too many attempts. Try again in {wait} seconds.", "retryAfter": wait}, [("Retry-After", str(wait))])
        with connect() as db:
            row = db.execute("SELECT id, username, password_hash FROM users WHERE username = ?", (username,)).fetchone()
        valid = verify_password(password, row[2] if row else DUMMY_HASH) and row is not None
        if not valid:
            LOGIN_THROTTLE.failed(username)
            return self.send_json(401, {"error": "Incorrect username or password"})
        LOGIN_THROTTLE.succeeded(username)
        token = secrets.token_urlsafe(32)
        now = int(time.time())
        with connect(write=True) as db:
            db.execute("DELETE FROM sessions WHERE expires_at <= ?", (now,))
            db.execute("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
                       (token_digest(token), row[0], now, now + SESSION_SECONDS))
        return self.send_json(200, {"username": row[1]}, [self.session_cookie(token, SESSION_SECONDS)])

    def log_message(self, fmt, *args):
        print("[api] " + fmt % args)


# ---------------------------------------------------------------- CLI

def prompt_password():
    if sys.stdin.isatty():
        first = getpass.getpass("New password: ")
        if first != getpass.getpass("Repeat password: "):
            sys.exit("Passwords do not match.")
    else:
        first = sys.stdin.readline().rstrip("\n")
    if len(first) < MIN_PASSWORD_LENGTH:
        sys.exit(f"Password must be at least {MIN_PASSWORD_LENGTH} characters.")
    return first


def manage_user(command, username):
    username = clean(username, 64).lower()
    if not username:
        sys.exit("A username is required.")
    init_db()
    with connect() as db:
        exists = db.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
        if command == "create-user" and exists:
            sys.exit(f"User '{username}' already exists. Use set-password to change the password.")
        if command == "set-password" and not exists:
            sys.exit(f"No user named '{username}'.")
    password_hash = hash_password(prompt_password())  # outside a transaction: people take a while to type
    with connect(write=True) as db:
        if exists:
            db.execute("UPDATE users SET password_hash = ? WHERE id = ?", (password_hash, exists[0]))
            db.execute("DELETE FROM sessions WHERE user_id = ?", (exists[0],))  # sign out everywhere
            print(f"Password updated for '{username}'. Existing sessions were signed out.")
        else:
            db.execute("INSERT INTO users (username, password_hash) VALUES (?, ?)", (username, password_hash))
            print(f"User '{username}' created.")


def serve():
    init_db()
    server = ThreadingHTTPServer(("127.0.0.1", 8000), ApiHandler)
    print(f"SQLite API running at http://127.0.0.1:8000 (database: {DB_PATH})")
    with connect() as db:
        if not db.execute("SELECT 1 FROM users LIMIT 1").fetchone():
            print("No dashboard users yet. Create one with: python3 server/app.py create-user <username>")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nAPI server stopped")
    finally:
        server.server_close()


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] in ("create-user", "set-password"):
        manage_user(sys.argv[1], sys.argv[2])
    elif len(sys.argv) == 1:
        serve()
    else:
        sys.exit(__doc__)
