"""Kiểm thử API quản trị bằng một DB tạm trong Docker Compose và thư mục ảnh riêng."""
import hashlib
import http.client
import json
import os
import secrets
import socket
import subprocess
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / ".local"
DLL = ROOT / "backend/bin/Release/net10.0/Urovo.Api.dll"


def postgres(*args):
    subprocess.run(["docker", "compose", "exec", "-T", "db", *args],
                   cwd=ROOT, check=True, stdout=subprocess.DEVNULL)


class AdminTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Mỗi lần chỉ tạo và thu hồi DB có tên ngẫu nhiên của riêng lần chạy này.
        dbname = "urovo_admin_test_" + secrets.token_hex(10)
        postgres("createdb", "-U", "urovo_owner", dbname)
        cls.addClassCleanup(postgres, "dropdb", "-U", "urovo_owner", dbname)
        postgres("psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-U", "urovo_owner", "-d", dbname,
                 "-f", "/catalog/schema.sql", "-f", "/catalog/seed.sql", "-f", "/catalog/local_images.sql",
                 "-f", "/catalog/api.sql", "-f", "/catalog/migrations/002_admin.sql",
                 "-c", "GRANT SELECT ON products, categories, product_categories, product_assets, "
                 "product_spec_values, spec_definitions, accessories, product_accessories TO urovo_reader",
                 "-f", "/catalog/admin-grants.sql")
        temp = tempfile.TemporaryDirectory(dir=LOCAL)
        cls.addClassCleanup(temp.cleanup)
        public = Path(temp.name)
        (public / "uploads/urovo").mkdir(parents=True)
        (public / "urovo-vi.json").write_text("{}", encoding="utf-8")
        cls.public = public
        cls.secret = secrets.token_urlsafe(24)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            cls.port = sock.getsockname()[1]
        env = os.environ.copy()
        for key, role in [("Catalog", "reader"), ("Management", "writer")]:
            password = (LOCAL / ("pg-" + role)).read_text().strip()
            env["ConnectionStrings__" + key] = (
                f"Host=127.0.0.1;Port=55432;Database={dbname};Username=urovo_{role};Password={password}")
        env["Urovo__PublicRoot"] = str(public)
        env["Urovo__AdminPassword"] = cls.secret
        env["Logging__LogLevel__Default"] = "Warning"
        cls.proc = subprocess.Popen(["dotnet", str(DLL), "--urls", f"http://127.0.0.1:{cls.port}"],
                                    cwd=ROOT / "backend", env=env)
        cls.addClassCleanup(cls.stop)
        for _ in range(150):
            if cls.proc.poll() is not None:
                raise RuntimeError("API thử nghiệm đã dừng")
            try:
                with socket.create_connection(("127.0.0.1", cls.port), timeout=1):
                    return
            except OSError:
                time.sleep(0.1)
        raise RuntimeError("Hết thời gian chờ API thử nghiệm")

    @classmethod
    def stop(cls):
        if cls.proc.poll() is None:
            cls.proc.terminate()
            cls.proc.wait(timeout=15)

    def call(self, method, path, status=200, data=None, token=None, mime="application/json"):
        headers = {"Content-Type": mime}
        if token:
            headers["Authorization"] = "Bearer " + token
        if data is not None and not isinstance(data, bytes):
            data = json.dumps(data, ensure_ascii=False).encode()
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15)
        try:
            conn.request(method, path, data, headers)
            response = conn.getresponse()
            raw = response.read()
            self.assertEqual(response.status, status, (method, path, raw[:260] if response.status >= 400 else ""))
            if not raw:
                return None
            return json.loads(raw) if "json" in response.getheader("Content-Type", "") else raw
        finally:
            conn.close()

    def login(self, username, password, status=200):
        result = self.call("POST", "/api/admin/login", status, dict(username=username, password=password))
        if status == 200:
            return result["accessToken"]

    def test_accounts_and_roles(self):
        a = "/api/admin"
        self.call("GET", a + "/users", 401)
        self.login("admin", "khong-phai-mat-khau", 401)
        token = self.login("admin", self.secret)
        self.assertEqual(self.call("GET", a + "/me", token=token)["role"], "admin")
        users = self.call("GET", a + "/users", token=token)
        self.assertNotIn("password", str(users).lower())
        self.call("PUT", a + "/users/1", 409, dict(role="sales", enabled=False), token)
        for role in ("editor", "sales"):
            pw = secrets.token_urlsafe(18)
            user = self.call("POST", a + "/users", 201, dict(username=role, password=pw, role=role), token)
            key = self.login(role, pw)
            self.call("GET", a + "/users", 403, token=key)
            self.call("POST", a + "/users", 403, data={}, token=key)
            self.call("GET", a + "/requests", 200 if role == "sales" else 403, token=key)
            self.call("GET", a + "/products", 200 if role == "editor" else 403, token=key)
            if role == "sales":
                self.call("DELETE", a + "/products/dt630", 403, token=key)
            else:
                self.call("PUT", a + "/requests/1", 403, data={"status": "completed"}, token=key)
            self.call("PUT", a + "/users/" + str(user["id"]), 204, dict(role=role, enabled=False), token)
            self.call("GET", a + "/me", 401, token=key)
        self.call("POST", a + "/logout", 204, token=token)
        self.call("GET", a + "/me", 401, token=token)

    def test_catalog_workflow(self):
        token = self.login("admin", self.secret)

        def admin(method, route, body=None, expected=204):
            return self.call(method, "/api/admin/" + route, expected, body, token)

        def read(route):
            return admin("GET", route, expected=200)

        spec = self.call("GET", "/openapi/v1.json")
        self.assertEqual(spec["paths"]["/api/admin/products"]["post"]["security"], [{"Bearer": []}])
        self.assertNotIn("security", spec["paths"]["/api/admin/login"]["post"])
        catalog = read("products")
        self.assertEqual(len(catalog), 41)
        self.assertTrue(all(item["categories"] and item["coverUrl"].startswith("/uploads/urovo/") for item in catalog))
        self.assertTrue(all("archived" in item and "updatedAt" in item for item in catalog))
        self.assertTrue(read("products/dt630")["specifications"])
        self.assertTrue(read("specs"))
        self.assertTrue(read("accessories"))
        image = min((ROOT / "public/uploads/urovo").rglob("*.png"), key=lambda p: p.stat().st_size)
        data = image.read_bytes()
        self.call("POST", "/api/admin/media", 415, b"invalid", token, "image/png")
        media = self.call("POST", "/api/admin/media", 201, data, token, "image/png")
        multipart = (b'--urovo-test\r\nContent-Disposition: form-data; name="file"; filename="sample.png"\r\n'
                     b'Content-Type: image/png\r\n\r\n' + data + b'\r\n--urovo-test--\r\n')
        self.assertEqual(media, self.call("POST", "/api/admin/media", 201, multipart, token,
                                          "multipart/form-data; boundary=urovo-test"))
        url, key = media["url"], media["key"]
        self.assertEqual(key, hashlib.sha256(data).hexdigest()[:12])
        self.assertEqual(self.call("GET", url), data)
        self.assertEqual(read("media")["total"], 1)
        self.assertEqual(read("media/" + key)["url"], url)
        translation = f"media/{key}/translation"
        admin("PUT", translation, dict(title="Sai", layers=[[95, 0, 20, 40, "A"]]), 400)
        vi = dict(title="Ảnh minh họa", layers=[[10, 15, 60, 22, "Màn hình", "trang"]])
        admin("PUT", translation, vi)
        self.assertEqual(self.call("GET", "/urovo-vi.json")[key], vi)
        admin("DELETE", translation)
        self.assertNotIn("layers", self.call("GET", "/urovo-vi.json")[key])
        self.assertEqual((self.public / "urovo-vi.json").read_text(), "{}")

        cat = dict(slug="test-cat", name="Nhóm thử")
        admin("POST", "categories", cat, 201)
        admin("POST", "categories", cat, 409)
        admin("POST", "categories", dict(name="Nhóm con", slug="child", parentSlug="test-cat"), 201)
        admin("PUT", "categories/test-cat", dict(name="Nhóm cha", parentSlug="child"), 400)
        admin("DELETE", "categories/test-cat", expected=409)
        admin("DELETE", "categories/child")
        admin("PUT", "categories/test-cat", dict(name="Nhóm mới"))
        field = dict(code="test_spec", name="Thông số thử", unit="mm", valueType="numeric", filterable=True, sortOrder=80)
        admin("POST", "specs", field, 201)
        admin("PUT", "specs/test_spec", dict(field, name="Chiều dài"))
        admin("POST", "accessories", dict(slug="test-acc", name="Phụ kiện thử"), 201)
        admin("PUT", "accessories/test-acc", dict(name="Cáp kết nối"))
        base = "products/test-model"
        body = dict(model="Mẫu thử", slug="test-model", primaryCategory="test-cat", additionalCategories=["may-in"],
                    specifications={"test_spec": "2.5"}, coverUrl=url, description="Máy kiểm thử")
        admin("POST", "products", dict(body, coverUrl="https://www.urovo.com/"), 400)
        admin("POST", "products", body, 201)
        admin("PUT", base, dict(body, model="Phải hoàn tác", specifications={"test_spec": "abc"}), 400)
        self.assertEqual(read(base)["model"], body["model"])
        admin("PUT", base, dict(read(base), model="Mẫu thử mới"))
        admin("DELETE", "specs/test_spec", expected=409)
        admin("DELETE", "categories/test-cat", expected=409)
        link = base + "/accessories/test-acc"
        admin("PUT", link, dict(imageUrl=url, relation="optional", sortOrder=1))
        self.assertEqual(read(base + "/accessories")[0]["slug"], "test-acc")
        admin("DELETE", "accessories/test-acc", expected=409)
        detail = self.call("GET", "/api/" + base)
        self.assertEqual(detail["specifications"][0]["numericValue"], 2.5)
        self.assertEqual(detail["accessories"][0]["name"], "Cáp kết nối")
        self.assertEqual(len(detail["categories"]), 2)
        cover_id = read(base + "/images")[0]["id"]
        admin("DELETE", f"{base}/images/{cover_id}", expected=404)
        # Kiểm tra cả tải lên và liên kết ảnh WebP với một sản phẩm.
        other = next(p for p in (ROOT / "public/uploads/urovo").rglob("*.webp")
                     if 40000 <= p.stat().st_size < 200000)
        second = self.call("POST", "/api/admin/media", 201, other.read_bytes(), token, "image/webp")
        self.assertTrue(second["url"].endswith(".webp"))
        photo = dict(url=second["url"], title="Ảnh phụ", type="Tính năng", sortOrder=2)
        photo_id = admin("POST", base + "/images", photo, 201)["id"]
        admin("PUT", f"{base}/images/{photo_id}", dict(photo, title="Đã đổi"))
        self.assertEqual(self.call("GET", "/api/" + base)["images"][-1]["title"], "Đã đổi")
        admin("DELETE", f"{base}/images/{photo_id}")
        admin("DELETE", link)
        admin("DELETE", "accessories/test-acc")

        request = dict(kind="quote", productSlug="test-model", quantity=3, customerName="Khách thử",
                       email="customer@example.com", message="Xin báo giá")
        self.call("GET", "/api/requests", 405)
        self.call("GET", "/api/admin/requests", 401)
        self.call("POST", "/api/requests", 400, dict(request, email=None))
        self.call("POST", "/api/requests", 201, dict(kind="consultation", customerName="Khách", phone="0900000000"))
        receipt = self.call("POST", "/api/requests", 201, request)
        self.assertEqual(set(receipt), {"id", "status"})
        route = "requests/" + str(receipt["id"])
        admin("PUT", route, dict(status="in_progress", staffNote="Liên hệ lại"))
        self.assertEqual(read("requests?kind=quote&status=in_progress")["total"], 1)
        self.assertEqual(read(route)["updatedBy"], "admin")
        # Menu và bộ lọc trên trang công khai phải phản ánh ngay thao tác ẩn/khôi phục.
        def public_slugs():
            visible = self.call("GET", "/api/showcase")["products"]
            return {entry["card"]["slug"] for entry in visible}

        self.assertIn("test-model", public_slugs())
        admin("DELETE", base)
        self.assertNotIn("test-model", public_slugs())
        self.call("GET", "/api/" + base, 404)
        self.call("POST", "/api/requests", 404, request)
        self.assertEqual(read(route)["productModel"], "Mẫu thử mới")
        self.assertEqual(self.call("GET", "/api/health")["products"], 41)
        self.assertFalse(self.call("GET", "/api/filters?category=test-cat"))
        self.assertEqual(self.call("GET", "/api/products?category=test-cat")["total"], 0)
        self.assertEqual(next(c for c in read("categories") if c["slug"] == "test-cat")["productCount"], 0)
        admin("POST", base + "/restore")
        self.assertIn("test-model", public_slugs())
        self.assertEqual(self.call("GET", "/api/products?spec=test_spec&value=2.5")["total"], 1)
        admin("PUT", base, dict(body, primaryCategory="may-in", additionalCategories=[], specifications={"os": "Android"}))
        admin("DELETE", "specs/test_spec")
        admin("DELETE", "categories/test-cat")

    def test_password_change(self):
        token = self.login("admin", self.secret)
        pw = secrets.token_urlsafe(28)
        self.call("POST", "/api/admin/users", 201, dict(username="staff", password=pw, role="editor"), token)
        session = self.login("staff", pw)
        new_password = secrets.token_urlsafe(30)
        self.call("PUT", "/api/admin/password", 204, dict(currentPassword=pw, newPassword=new_password), session)
        self.call("GET", "/api/admin/me", 401, token=session)
        self.login("staff", pw, 401)
        self.login("staff", new_password)


if __name__ == "__main__":
    unittest.main(verbosity=2)

