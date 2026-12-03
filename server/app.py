from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import sqlite3
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / ".data"
DB_PATH = DATA_DIR / "catalog.sqlite3"
ALLOWED_KEYS = {
    "everly-products",
    "everly-categories",
    "everly-customer-requests",
    "everly-quotations",
}


def connect():
    DATA_DIR.mkdir(exist_ok=True)
    db = sqlite3.connect(DB_PATH)
    db.execute(
        "CREATE TABLE IF NOT EXISTS app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
    )
    return db


class ApiHandler(BaseHTTPRequestHandler):
    def send_json(self, status, payload):
        body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            self.send_json(200, {"ok": True, "database": "sqlite"})
            return
        if path == "/api/state":
            with connect() as db:
                rows = db.execute("SELECT key, value FROM app_state").fetchall()
            self.send_json(200, {key: value for key, value in rows})
            return
        prefix = "/api/state/"
        if path.startswith(prefix):
            key = unquote(path[len(prefix):])
            if key not in ALLOWED_KEYS:
                self.send_json(404, {"error": "Unknown state key"})
                return
            with connect() as db:
                row = db.execute("SELECT value FROM app_state WHERE key = ?", (key,)).fetchone()
            self.send_json(200, {"key": key, "value": row[0] if row else None})
            return
        self.send_json(404, {"error": "Not found"})

    def do_PUT(self):
        path = urlparse(self.path).path
        prefix = "/api/state/"
        if not path.startswith(prefix):
            self.send_json(404, {"error": "Not found"})
            return
        key = unquote(path[len(prefix):])
        if key not in ALLOWED_KEYS:
            self.send_json(404, {"error": "Unknown state key"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(length))
            value = payload["value"]
            json.loads(value)
            if not isinstance(value, str):
                raise ValueError("value must be a JSON string")
        except (ValueError, KeyError, TypeError, json.JSONDecodeError):
            self.send_json(400, {"error": "Expected a JSON string in the value field"})
            return
        with connect() as db:
            db.execute(
                "INSERT INTO app_state (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) "
                "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP",
                (key, value),
            )
        self.send_json(200, {"ok": True, "key": key})

    def log_message(self, fmt, *args):
        print("[api] " + fmt % args)


if __name__ == "__main__":
    connect().close()
    server = ThreadingHTTPServer(("127.0.0.1", 8000), ApiHandler)
    print("SQLite API running at http://127.0.0.1:8000 (database: .data/catalog.sqlite3)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nAPI server stopped")
    finally:
        server.server_close()
