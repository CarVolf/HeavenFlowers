"""API tests (standard library only). Run: python3 -m unittest discover server"""
import http.client
import json
import os
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

os.environ["CATALOG_DB_PATH"] = str(Path(tempfile.mkdtemp()) / "test.sqlite3")
import app  # noqa: E402  (must be imported after the test database path is set)

app.ApiHandler.log_message = lambda *args: None
PASSWORD = "correct horse battery"
ENQUIRY = {"name": "Test Customer", "phone": "0000000000", "selectedProducts": [{"sku": "A", "name": "Arch", "category": "Stage", "quantity": 2}]}


class ApiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), app.ApiHandler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.password_hash = app.hash_password(PASSWORD)

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        with app.connect() as db:
            for table in ("app_state", "sessions", "users"):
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
        data = json.loads(response.read())
        connection.close()
        return response.status, data, response.headers

    def sign_in(self):
        status, _, headers = self.call("POST", "/api/auth/login", {"username": "Owner", "password": PASSWORD})
        self.assertEqual(status, 200)
        self.cookie = headers["Set-Cookie"].split(";")[0]
        return headers["Set-Cookie"]

    def quote(self, request_id, status="Quotation sent"):
        return self.call("POST", "/api/quotations", {
            "id": "QT-1", "requestId": request_id, "customer": "Test", "total": 100, "status": status,
            "internalNotes": "margin is thin", "items": [{"sku": "A", "name": "Arch", "quantity": 2, "unitPrice": 50, "cost": 1}]})

    def test_dashboard_routes_need_a_session(self):
        for method, path in [("GET", "/api/state"), ("GET", "/api/state/everly-customer-requests"), ("PUT", "/api/state/everly-products"),
                             ("POST", "/api/quotations"), ("POST", "/api/requests/EV-1/status"), ("GET", "/api/auth/me")]:
            status, _, _ = self.call(method, path, {} if method != "GET" else None)
            self.assertEqual(status, 401, path)

    def test_sign_in_and_out(self):
        self.assertEqual(self.call("POST", "/api/auth/login", {"username": "owner", "password": "wrong"})[0], 401)
        cookie = self.sign_in()
        self.assertIn("HttpOnly", cookie)
        self.assertIn("SameSite=Lax", cookie)
        self.assertEqual(self.call("GET", "/api/state")[0], 200)
        self.call("POST", "/api/auth/logout", {})
        self.assertEqual(self.call("GET", "/api/state")[0], 401)

    def test_expired_session_is_refused(self):
        self.sign_in()
        with app.connect() as db:
            db.execute("UPDATE sessions SET expires_at = 0")
        self.assertEqual(self.call("GET", "/api/state")[0], 401)

    def test_repeated_failures_are_delayed(self):
        for _ in range(app.LoginThrottle.FREE_ATTEMPTS):
            self.call("POST", "/api/auth/login", {"username": "owner", "password": "wrong"})
        self.assertEqual(self.call("POST", "/api/auth/login", {"username": "owner", "password": PASSWORD})[0], 429)

    def test_cross_site_changes_are_refused(self):
        self.sign_in()
        body = {"value": "[]"}
        self.assertEqual(self.call("PUT", "/api/state/everly-products", body, {"Origin": "https://evil.example"})[0], 403)
        self.assertEqual(self.call("PUT", "/api/state/everly-products", body, {"Content-Type": "text/plain"})[0], 403)

    def test_public_catalog_hides_inactive_and_private_fields(self):
        self.sign_in()
        products = [{"sku": "A", "name": "Arch", "state": "Active", "supplier": "x"}, {"sku": "B", "name": "Old", "state": "Inactive"}]
        self.call("PUT", "/api/state/everly-products", {"value": json.dumps(products)})
        _, data, _ = self.call("GET", "/api/public/catalog", signed_in=False)
        self.assertEqual(data["products"], [{"sku": "A", "name": "Arch", "state": "Active"}])

    def test_simultaneous_enquiries_and_edits_are_all_kept(self):
        self.sign_in()
        first = self.call("POST", "/api/requests", ENQUIRY)[1]["id"]
        jobs = [threading.Thread(target=self.call, args=("POST", "/api/requests", ENQUIRY)) for _ in range(10)]
        jobs += [threading.Thread(target=self.call, args=("POST", f"/api/requests/{first}/status", {"status": "Under review"}))]
        for job in jobs: job.start()
        for job in jobs: job.join()
        requests = json.loads(self.call("GET", "/api/state/everly-customer-requests")[1]["value"])
        self.assertEqual(len({r["id"] for r in requests}), 11)
        self.assertEqual(next(r for r in requests if r["id"] == first)["status"], "Under review")

    def test_whole_list_save_cannot_replace_enquiries(self):
        self.sign_in()
        self.assertEqual(self.call("PUT", "/api/state/everly-customer-requests", {"value": "[]"})[0], 200)  # first import
        self.assertEqual(self.call("PUT", "/api/state/everly-customer-requests", {"value": "[]"})[0], 409)

    def test_large_product_lists_can_be_saved(self):
        self.sign_in()
        self.assertEqual(self.call("PUT", "/api/state/everly-products", {"value": json.dumps(["x" * 200_000])})[0], 200)

    def test_quotation_lifecycle(self):
        request_id = self.call("POST", "/api/requests", ENQUIRY)[1]["id"]
        self.sign_in()
        draft = self.quote(request_id, "Quotation draft")[1]["token"]
        self.assertEqual(self.call("GET", f"/api/public/quotations/{draft}", signed_in=False)[0], 404)
        self.assertEqual(self.call("GET", f"/api/public/quotations/{draft}")[0], 200)  # studio preview
        self.assertEqual(self.call("POST", f"/api/quotations/{draft}/respond", {"status": "Accepted"})[0], 404)
        sent = self.quote(request_id)[1]["token"]
        self.assertEqual(self.call("GET", f"/api/public/quotations/{draft}")[0], 404)  # replaced link is dead
        _, public, _ = self.call("GET", f"/api/public/quotations/{sent}", signed_in=False)
        self.assertEqual(public["total"], 100)
        for private in ("internalNotes", "token"):
            self.assertNotIn(private, public)
        self.assertNotIn("cost", public["items"][0])
        self.assertEqual(self.call("POST", f"/api/quotations/{sent}/respond", {"status": "Accepted"}, signed_in=False)[0], 200)
        requests = json.loads(self.call("GET", "/api/state/everly-customer-requests")[1]["value"])
        self.assertEqual(requests[0]["status"], "Accepted")

    def test_bad_enquiries_are_rejected(self):
        for change in ({"name": ""}, {"selectedProducts": []}, {"selectedProducts": [{"sku": "A", "quantity": 0}]}):
            self.assertEqual(self.call("POST", "/api/requests", {**ENQUIRY, **change})[0], 400)


if __name__ == "__main__":
    unittest.main()
