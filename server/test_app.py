"""API tests (standard library only). Run: python3 -m unittest discover server"""
import base64
import http.client
import json
import os
import sqlite3
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

os.environ["CATALOG_DB_PATH"] = str(Path(tempfile.mkdtemp()) / "test.sqlite3")
import app  # noqa: E402  (must be imported after the test database path is set)

app.ApiHandler.log_message = lambda *args: None
PASSWORD = "correct horse battery"
SQUARE = (app.SEED_DIR / "photo-1519741497674-611481863552.jpg").read_bytes()


def jpeg(width=800, height=800, size=None):
    """A real JPEG with its header dimensions changed, padded to an exact byte size when asked."""
    data = bytearray(SQUARE)
    at = next(i for i in range(len(data)) if data[i] == 0xFF and data[i + 1] in (0xC0, 0xC2))
    data[at + 5:at + 9] = height.to_bytes(2, "big") + width.to_bytes(2, "big")
    if size:
        data[-2:-2] = b"\0" * (size - len(data))
    return base64.b64encode(bytes(data)).decode()


class ApiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app.init_db()
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), app.ApiHandler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.password_hash = app.hash_password(PASSWORD)

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        with app.connect(write=True) as db:
            for table in ("quotations", "enquiries", "sessions", "users"):
                db.execute(f"DELETE FROM {table}")
            db.execute("INSERT INTO users (username, password_hash) VALUES ('owner', ?)", (self.password_hash,))
        app.LOGIN_THROTTLE.state.clear()
        app.SUBMISSION_LIMIT.hits.clear()
        self.cookie = None

    def call(self, method, path, body=None, headers=None, signed_in=True):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=10)
        sent = {"Content-Type": "application/json", **(headers or {})}
        if signed_in and self.cookie:
            sent["Cookie"] = self.cookie
        connection.request(method, path, None if body is None else json.dumps(body), sent)
        response = connection.getresponse()
        data = response.read()
        data = json.loads(data) if response.headers["Content-Type"].startswith("application/json") else data
        connection.close()
        return response.status, data, response.headers

    def sign_in(self):
        status, _, headers = self.call("POST", "/api/auth/login", {"username": "Owner", "password": PASSWORD})
        self.assertEqual(status, 200)
        self.cookie = headers["Set-Cookie"].split(";")[0]
        return headers["Set-Cookie"]

    def dashboard(self):
        return self.call("GET", "/api/dashboard")[1]

    def catalog(self):
        return self.call("GET", "/api/public/catalog", signed_in=False)[1]["products"]

    def enquiry(self, **changes):
        body = {"name": "Test Customer", "phone": "0000000000", "items": [{"id": self.catalog()[0]["id"], "quantity": 2}], **changes}
        return self.call("POST", "/api/requests", body, signed_in=False)

    def quote(self, request_id, price=50, status="Quotation sent", **changes):
        item = next(r for r in self.dashboard()["requests"] if r["id"] == request_id)["items"][0]
        return self.call("POST", "/api/quotations", {"requestId": request_id, "status": status, "prices": {str(item["id"]): price}, "internalNotes": "margin is thin", **changes})

    def product(self, **changes):
        return self.call("POST", "/api/products", {"name": "New Arch", "image": jpeg(), **changes})

    # ---- access
    def test_dashboard_routes_need_a_session(self):
        for method, path in [("GET", "/api/dashboard"), ("GET", "/api/auth/me"), ("POST", "/api/products"), ("PUT", "/api/products/1"), ("DELETE", "/api/products/1"),
                             ("POST", "/api/categories"), ("DELETE", "/api/categories/1"), ("POST", "/api/quotations"), ("POST", "/api/requests/EV-1/status")]:
            self.assertEqual(self.call(method, path, {} if method != "GET" else None)[0], 401, path)

    def test_sign_in_and_out(self):
        self.assertEqual(self.call("POST", "/api/auth/login", {"username": "owner", "password": "wrong"})[0], 401)
        cookie = self.sign_in()
        self.assertIn("HttpOnly", cookie)
        self.assertIn("SameSite=Lax", cookie)
        self.assertEqual(self.call("GET", "/api/dashboard")[0], 200)
        self.call("POST", "/api/auth/logout", {})
        self.assertEqual(self.call("GET", "/api/dashboard")[0], 401)

    def test_expired_session_is_refused(self):
        self.sign_in()
        with app.connect(write=True) as db:
            db.execute("UPDATE sessions SET expires_at = 0")
        self.assertEqual(self.call("GET", "/api/dashboard")[0], 401)

    def test_repeated_failures_are_delayed(self):
        for _ in range(app.LoginThrottle.FREE_ATTEMPTS):
            self.call("POST", "/api/auth/login", {"username": "owner", "password": "wrong"})
        self.assertEqual(self.call("POST", "/api/auth/login", {"username": "owner", "password": PASSWORD})[0], 429)

    def test_cross_site_changes_are_refused(self):
        self.sign_in()
        self.assertEqual(self.call("POST", "/api/categories", {"name": "X"}, {"Origin": "https://evil.example"})[0], 403)
        self.assertEqual(self.call("DELETE", "/api/products/1", None, {"Content-Type": "text/plain"})[0], 403)

    def test_unknown_paths_are_not_errors(self):
        self.sign_in()
        for path in ("/", "/api/", "/api/nope", "/api/products/abc"):
            self.assertEqual(self.call("PUT", path, {})[0], 404, path)

    # ---- catalog
    def test_product_needs_only_a_name_and_picture(self):
        self.sign_in()
        status, product, _ = self.product()
        self.assertEqual((status, product["price"], product["state"]), (201, None, "Active"))
        self.assertEqual(self.catalog()[0]["name"], "New Arch")
        status, data, headers = self.call("GET", product["image"], signed_in=False)
        self.assertEqual((status, headers["Content-Type"], len(data)), (200, "image/jpeg", len(SQUARE)))
        for change in ({"name": " "}, {"image": ""}, {"image": "!!"}, {"image": base64.b64encode(b"<script>").decode()}, {"price": 0}, {"price": "abc"}, {"price": -5}, {"sku": "ws-014"}):
            self.assertEqual(self.product(**change)[0], 400, change)
        self.call("DELETE", f"/api/products/{product['id']}")

    def test_pictures_must_be_square_and_at_most_128_kb(self):
        self.sign_in()
        self.assertEqual(self.product(image=jpeg(800, 600))[1]["error"], "The picture must be square (1:1)")
        self.assertEqual(self.product(image=jpeg(size=131073))[1]["error"], "The picture must be 128 KB or smaller")
        status, product, _ = self.product(image=jpeg(size=131072))
        self.assertEqual(status, 201)
        self.call("DELETE", f"/api/products/{product['id']}")

    def test_editing_and_deleting_leave_no_unused_pictures(self):
        self.sign_in()
        product = self.product(price=1234.5, description="Old")[1]
        kept = self.call("PUT", f"/api/products/{product['id']}", {"name": "Renamed", "state": "Inactive"})[1]
        self.assertEqual((kept["image"], kept["price"], kept["state"]), (product["image"], None, "Inactive"))
        self.assertNotIn("Renamed", [p["name"] for p in self.catalog()])
        changed = self.call("PUT", f"/api/products/{product['id']}", {"name": "Renamed", "image": jpeg()})[1]
        self.assertNotEqual(changed["image"], product["image"])
        self.assertEqual(self.call("GET", product["image"])[0], 404)
        self.assertEqual(self.call("DELETE", f"/api/products/{product['id']}")[0], 200)
        with app.connect() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM images").fetchone()[0], db.execute("SELECT count(*) FROM products").fetchone()[0])

    def test_category_in_use_cannot_be_deleted(self):
        self.sign_in()
        self.assertEqual(self.call("POST", "/api/categories", {"name": "wedding stage"})[0], 400)
        self.assertEqual(self.call("POST", "/api/categories", {"name": "Balloons"})[0], 201)
        ids = {c["name"]: c["id"] for c in self.dashboard()["categories"]}
        self.assertEqual(self.call("DELETE", f"/api/categories/{ids['Wedding Stage']}")[0], 400)
        self.assertEqual(self.call("DELETE", f"/api/categories/{ids['Balloons']}")[0], 200)

    # ---- enquiries and quotations
    def test_simultaneous_enquiries_and_edits_are_all_kept(self):
        self.sign_in()
        first = self.enquiry()[1]["id"]
        jobs = [threading.Thread(target=self.enquiry) for _ in range(10)]
        jobs += [threading.Thread(target=self.call, args=("POST", f"/api/requests/{first}/status", {"status": "Under review"}))]
        for job in jobs: job.start()
        for job in jobs: job.join()
        requests = self.dashboard()["requests"]
        self.assertEqual(len({r["id"] for r in requests}), 11)
        self.assertEqual(next(r for r in requests if r["id"] == first)["status"], "Under review")

    def test_bad_enquiries_are_rejected(self):
        self.sign_in()
        hidden = next(p["id"] for p in self.dashboard()["products"] if p["state"] == "Inactive")
        for change in ({"name": ""}, {"phone": ""}, {"items": []}, {"items": [{"id": 1, "quantity": 0}]}, {"items": [{"id": hidden, "quantity": 1}]}, {"items": [{"id": 999999, "quantity": 1}]}, {"eventDate": "soon"}):
            self.assertEqual(self.enquiry(**change)[0], 400, change)

    def test_quotation_lifecycle(self):
        self.sign_in()
        request_id = self.enquiry()[1]["id"]
        draft = self.quote(request_id, status="Quotation draft")[1]
        self.assertEqual(self.call("GET", f"/api/public/quotations/{draft['token']}", signed_in=False)[0], 404)
        self.assertEqual(self.call("GET", f"/api/public/quotations/{draft['token']}")[0], 200)  # studio preview
        self.assertEqual(self.call("POST", f"/api/quotations/{draft['token']}/respond", {"status": "Accepted"})[0], 404)
        self.assertEqual(self.quote(request_id, price=0)[0], 400)  # can't send unpriced
        sent = self.quote(request_id)[1]
        self.assertEqual(sent["id"], draft["id"])
        self.assertEqual(self.call("GET", f"/api/public/quotations/{draft['token']}")[0], 404)  # replaced link is dead
        public = self.call("GET", f"/api/public/quotations/{sent['token']}", signed_in=False)[1]
        self.assertFalse({"internalNotes", "token"} & set(public))
        self.assertEqual(self.call("POST", f"/api/quotations/{sent['token']}/respond", {"status": "Accepted"}, signed_in=False)[1]["status"], "Accepted")
        self.assertEqual(self.dashboard()["requests"][0]["status"], "Accepted")

    def test_total_is_worked_out_by_the_server(self):
        self.sign_in()
        request_id = self.enquiry()[1]["id"]
        quote = self.quote(request_id, price=999.99, charge=100, discount=12.5, tax=18, total=1)[1]
        self.assertEqual(quote["total"], 2182.98)  # 1999.98 - 250.00 + 100, plus 18%

    # ---- upgrading
    def test_existing_database_is_backed_up_and_keeps_its_logins(self):
        folder, original = Path(tempfile.mkdtemp()), app.DB_PATH
        app.DB_PATH = folder / "catalog.sqlite3"
        try:
            old = sqlite3.connect(app.DB_PATH)
            old.executescript("CREATE TABLE app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP); INSERT INTO users (username, password_hash) VALUES ('admin', 'x');")
            old.close()
            app.init_db()
            app.init_db()  # a second start changes nothing
            with app.connect() as db:
                self.assertEqual([row["username"] for row in db.execute("SELECT username FROM users")], ["admin"])
                self.assertEqual(db.execute("SELECT count(*) FROM products").fetchone()[0], 6)
            self.assertEqual(len(list(folder.glob("*before-v1*"))), 1)
        finally:
            app.DB_PATH = original


if __name__ == "__main__":
    unittest.main()
