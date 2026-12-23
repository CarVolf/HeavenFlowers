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
from pathlib import Path
from datetime import datetime, timezone
from urllib.parse import unquote, urlparse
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
ALLOWED_KEYS = {
    "everly-products",
    "everly-categories",
    "everly-customer-requests",
    "everly-quotations",
}
PRODUCTS_KEY = "everly-products"
CATEGORIES_KEY = "everly-categories"
REQUESTS_KEY = "everly-customer-requests"
QUOTATIONS_KEY = "everly-quotations"
# Customers and other devices change these lists too, so the dashboard edits them one record at a
# time. Whole-list saves are only accepted to import a browser's data when nothing is stored yet.
SHARED_KEYS = {REQUESTS_KEY, QUOTATIONS_KEY}
MAX_BODY = 64 * 1024
MAX_STATE_BODY = 5 * 1024 * 1024  # signed-in whole-list saves
REQUEST_STATUSES = {"Under review", "Cancelled"}
QUOTE_DRAFT, QUOTE_SENT = "Quotation draft", "Quotation sent"
QUOTE_RESPONSES = {"Accepted", "Rejected", "Revision requested"}

SESSION_COOKIE = "hf_session"
SESSION_SECONDS = int(float(os.environ.get("SESSION_DAYS", "7")) * 86400)
COOKIE_SECURE = os.environ.get("COOKIE_SECURE") == "1"
# Extra origins allowed to make changes, e.g. "https://heavenflowers.in" when a reverse proxy rewrites Host.
ALLOWED_ORIGINS = [o for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]
PBKDF2_ITERATIONS = 600_000
MIN_PASSWORD_LENGTH = 10

# Only these fields of a stored record are ever sent to customers.
PUBLIC_PRODUCT_FIELDS = ("name", "category", "sku", "price", "image", "description", "state")
PUBLIC_CATEGORY_FIELDS = ("name", "count", "color", "icon")
PUBLIC_QUOTE_FIELDS = ("id", "requestId", "customer", "event", "charge", "discount", "tax", "total",
                       "advancePercent", "advanceAmount", "validity", "terms", "status", "customerRespondedAt")
PUBLIC_QUOTE_ITEM_FIELDS = ("sku", "name", "category", "quantity", "unitPrice")


# ---------------------------------------------------------------- storage

def connect():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH, timeout=10)
    db.execute("CREATE TABLE IF NOT EXISTS app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")
    db.execute("CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")
    db.execute("CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)")
    return db


def clean(value, limit):
    return str(value or "").strip()[:limit]


def pick(record, fields):
    return {field: record[field] for field in fields if isinstance(record, dict) and field in record}


def read_list(db, key):
    row = db.execute("SELECT value FROM app_state WHERE key = ?", (key,)).fetchone()
    try:
        data = json.loads(row[0]) if row else []
    except json.JSONDecodeError:
        data = []
    return data if isinstance(data, list) else []


def write_list(db, key, items):
    db.execute(
        "INSERT INTO app_state (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) "
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP",
        (key, json.dumps(items, separators=(",", ":"))),
    )


def public_quote(quote):
    data = pick(quote, PUBLIC_QUOTE_FIELDS)
    data["items"] = [pick(item, PUBLIC_QUOTE_ITEM_FIELDS) for item in quote.get("items", []) if isinstance(item, dict)]
    return data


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


# ---------------------------------------------------------------- customer enquiries

def next_request_id(existing):
    year = datetime.now().year
    prefix = f"EV-{year}-"
    used = [int(r["id"][len(prefix):]) for r in existing
            if isinstance(r, dict) and str(r.get("id", "")).startswith(prefix) and str(r["id"][len(prefix):]).isdigit()]
    # Start above the dashboard's demo IDs so new enquiries never collide with them.
    return f"{prefix}{max(used + [100]) + 1:03d}"


def build_submission(payload, existing):
    name = clean(payload.get("name"), 80)
    phone = clean(payload.get("phone"), 24)
    products = payload.get("selectedProducts")
    if not name or not phone or not isinstance(products, list) or not products or len(products) > 200:
        raise ValueError("Name, phone and at least one selected product are required")
    selected = []
    for item in products:
        if not isinstance(item, dict):
            raise ValueError("Invalid product selection")
        quantity = int(item.get("quantity", 0))
        if quantity < 1 or quantity > 9999:
            raise ValueError("Invalid quantity")
        selected.append({"sku": clean(item.get("sku"), 40), "name": clean(item.get("name"), 120),
                         "quantity": quantity, "category": clean(item.get("category"), 80)})
    event_type = clean(payload.get("eventType"), 60)
    return {
        "id": next_request_id(existing), "name": name, "event": event_type or "Celebration enquiry",
        "date": clean(payload.get("date"), 40) or "Date to be confirmed",
        "items": sum(i["quantity"] for i in selected), "received": "Just now", "status": "New request",
        "initials": "".join(part[0] for part in name.split()[:2]).upper(), "color": "sand",
        "phone": phone, "email": clean(payload.get("email"), 120), "venue": clean(payload.get("venue"), 160),
        "notes": clean(payload.get("notes"), 2000), "eventType": event_type,
        "submittedAt": datetime.now(timezone.utc).isoformat(), "selectedProducts": selected,
    }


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
                products = read_list(db, PRODUCTS_KEY)
                categories = read_list(db, CATEGORIES_KEY)
            return self.send_json(200, {
                # null means the owner has not saved a catalog yet; the page then shows its built-in collection.
                "products": [pick(p, PUBLIC_PRODUCT_FIELDS) for p in products if isinstance(p, dict) and p.get("state") == "Active"] if products else None,
                "categories": [pick(c, PUBLIC_CATEGORY_FIELDS) for c in categories] if categories else None,
            })
        if path.startswith("/api/public/quotations/"):
            token = unquote(path[len("/api/public/quotations/"):])
            with connect() as db:
                quote = next((q for q in read_list(db, QUOTATIONS_KEY) if isinstance(q, dict) and token and q.get("token") == token), None)
            # Drafts are only visible to the signed-in studio, as a preview.
            if quote and quote.get("status") == QUOTE_DRAFT and not self.current_user():
                quote = None
            return self.send_json(200, public_quote(quote)) if quote else self.send_json(404, {"error": "Quotation not found"})
        # Everything below requires a signed-in user.
        if not self.current_user():
            return self.send_json(401, {"error": "Sign in required"})
        if path == "/api/state":
            with connect() as db:
                rows = db.execute("SELECT key, value FROM app_state").fetchall()
            return self.send_json(200, {key: value for key, value in rows})
        if path.startswith("/api/state/"):
            key = unquote(path[len("/api/state/"):])
            if key not in ALLOWED_KEYS:
                return self.send_json(404, {"error": "Unknown state key"})
            with connect() as db:
                row = db.execute("SELECT value FROM app_state WHERE key = ?", (key,)).fetchone()
            return self.send_json(200, {"key": key, "value": row[0] if row else None})
        return self.send_json(404, {"error": "Not found"})

    def do_POST(self):
        path = urlparse(self.path).path
        if not self.same_origin_json():
            return self.send_json(403, {"error": "Cross-origin or non-JSON request refused"})
        if path == "/api/auth/logout":
            token = self.session_token()
            if token:
                with connect() as db:
                    db.execute("DELETE FROM sessions WHERE token_hash = ?", (token_digest(token),))
            return self.send_json(200, {"ok": True}, [self.session_cookie("", 0)])
        try:
            payload = self.read_json()
        except (ValueError, json.JSONDecodeError) as error:
            return self.send_json(400, {"error": str(error)})
        if path == "/api/auth/login":
            return self.login(payload)
        if path == "/api/requests":
            return self.submit_request(payload)
        if path.startswith("/api/quotations/") and path.endswith("/respond"):
            return self.respond_to_quote(unquote(path[len("/api/quotations/"):-len("/respond")]), payload)
        # Everything below requires a signed-in user.
        if not self.current_user():
            return self.send_json(401, {"error": "Sign in required"})
        if path == "/api/quotations":
            return self.save_quote(payload)
        if path.startswith("/api/requests/") and path.endswith("/status"):
            return self.set_request_status(unquote(path[len("/api/requests/"):-len("/status")]), payload)
        return self.send_json(404, {"error": "Not found"})

    def do_PUT(self):
        path = urlparse(self.path).path
        if not self.same_origin_json():
            return self.send_json(403, {"error": "Cross-origin or non-JSON request refused"})
        if not self.current_user():
            return self.send_json(401, {"error": "Sign in required"})
        if not path.startswith("/api/state/"):
            return self.send_json(404, {"error": "Not found"})
        key = unquote(path[len("/api/state/"):])
        if key not in ALLOWED_KEYS:
            return self.send_json(404, {"error": "Unknown state key"})
        try:
            value = self.read_json(MAX_STATE_BODY)["value"]
            if not isinstance(value, str):
                raise ValueError("value must be a JSON string")
            json.loads(value)
        except (ValueError, KeyError, TypeError, json.JSONDecodeError):
            return self.send_json(400, {"error": "Expected a JSON string in the value field"})
        with connect() as db:
            if key in SHARED_KEYS:
                saved = db.execute("INSERT INTO app_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING", (key, value)).rowcount
                if not saved:
                    return self.send_json(409, {"error": "This list is edited one record at a time"})
            else:
                db.execute(
                    "INSERT INTO app_state (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) "
                    "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP",
                    (key, value),
                )
        return self.send_json(200, {"ok": True, "key": key})

    # --- handlers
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
        with connect() as db:
            db.execute("DELETE FROM sessions WHERE expires_at <= ?", (now,))
            db.execute("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
                       (token_digest(token), row[0], now, now + SESSION_SECONDS))
        return self.send_json(200, {"username": row[1]}, [self.session_cookie(token, SESSION_SECONDS)])

    def submit_request(self, payload):
        if not SUBMISSION_LIMIT.allow():
            return self.send_json(429, {"error": "Too many enquiries right now. Please try again in a minute."})
        # Customers submit from their own devices: append server-side in one
        # transaction so concurrent enquiries never overwrite each other.
        db = connect()
        try:
            db.execute("BEGIN IMMEDIATE")
            existing = read_list(db, REQUESTS_KEY)
            try:
                record = build_submission(payload, existing)
            except (ValueError, TypeError) as error:
                db.rollback()
                return self.send_json(400, {"error": str(error)})
            write_list(db, REQUESTS_KEY, [record] + existing)
            db.commit()
        finally:
            db.close()
        return self.send_json(201, {"id": record["id"]})

    def set_request_status(self, request_id, payload):
        status = payload.get("status")
        if status not in REQUEST_STATUSES:
            return self.send_json(400, {"error": "Unknown request status"})
        db = connect()
        try:
            db.execute("BEGIN IMMEDIATE")
            requests = read_list(db, REQUESTS_KEY)
            record = next((r for r in requests if isinstance(r, dict) and r.get("id") == request_id), None)
            if record is None:
                db.rollback()
                return self.send_json(404, {"error": "Request not found"})
            record["status"] = status
            write_list(db, REQUESTS_KEY, requests)
            db.commit()
        finally:
            db.close()
        return self.send_json(200, {"id": request_id, "status": status})

    def save_quote(self, payload):
        """Create or replace the quotation for a request. Each save gets a new link, so a customer
        can never accept a version they did not see."""
        if payload.get("status") not in (QUOTE_DRAFT, QUOTE_SENT) or not isinstance(payload.get("items"), list) or not payload["items"]:
            return self.send_json(400, {"error": "A quotation needs items and a draft or sent status"})
        db = connect()
        try:
            db.execute("BEGIN IMMEDIATE")
            requests = read_list(db, REQUESTS_KEY)
            record = next((r for r in requests if isinstance(r, dict) and r.get("id") == payload.get("requestId")), None)
            if record is None:
                db.rollback()
                return self.send_json(404, {"error": "Request not found"})
            quote = {**payload, "token": secrets.token_urlsafe(32), "createdAt": datetime.now(timezone.utc).isoformat()}
            quotes = [q for q in read_list(db, QUOTATIONS_KEY) if not (isinstance(q, dict) and q.get("requestId") == record["id"])]
            record["status"] = quote["status"]
            write_list(db, QUOTATIONS_KEY, [quote] + quotes)
            write_list(db, REQUESTS_KEY, requests)
            db.commit()
        finally:
            db.close()
        return self.send_json(200, quote)

    def respond_to_quote(self, token, payload):
        status = payload.get("status")
        if not token or status not in QUOTE_RESPONSES:
            return self.send_json(400, {"error": "Unknown quotation response"})
        db = connect()
        try:
            db.execute("BEGIN IMMEDIATE")
            quotes = read_list(db, QUOTATIONS_KEY)
            quote = next((q for q in quotes if isinstance(q, dict) and q.get("token") == token), None)
            if quote is None or quote.get("status") == QUOTE_DRAFT:
                db.rollback()
                return self.send_json(404, {"error": "Quotation not found"})
            quote["status"] = status
            quote["customerRespondedAt"] = datetime.now(timezone.utc).isoformat()
            write_list(db, QUOTATIONS_KEY, quotes)
            requests = read_list(db, REQUESTS_KEY)
            for item in requests:
                if isinstance(item, dict) and item.get("id") == quote.get("requestId"):
                    item["status"] = status
            write_list(db, REQUESTS_KEY, requests)
            db.commit()
        finally:
            db.close()
        return self.send_json(200, public_quote(quote))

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
    with connect() as db:
        exists = db.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
        if command == "create-user" and exists:
            sys.exit(f"User '{username}' already exists. Use set-password to change the password.")
        if command == "set-password" and not exists:
            sys.exit(f"No user named '{username}'.")
        password_hash = hash_password(prompt_password())
        if exists:
            db.execute("UPDATE users SET password_hash = ? WHERE id = ?", (password_hash, exists[0]))
            db.execute("DELETE FROM sessions WHERE user_id = ?", (exists[0],))  # sign out everywhere
            print(f"Password updated for '{username}'. Existing sessions were signed out.")
        else:
            db.execute("INSERT INTO users (username, password_hash) VALUES (?, ?)", (username, password_hash))
            print(f"User '{username}' created.")


def serve():
    connect().close()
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
