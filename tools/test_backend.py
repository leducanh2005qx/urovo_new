"""Kiểm tra HTTP của danh mục đang chạy bằng thư viện chuẩn Python."""
import http.client
import json
import re
import unittest
import zipfile
from pathlib import Path
from urllib.parse import urlencode

from xlsx_to_postgres_seed import load_shared_strings, read_sheet, sheet_map

ROOT = Path(__file__).resolve().parents[1]


class CatalogApiTest(unittest.TestCase):
    def setUp(self):
        self.http = http.client.HTTPConnection("127.0.0.1", 5080, timeout=15)
        self.addCleanup(self.http.close)

    def request(self, path, status=200, method="GET"):
        self.http.request(method, path)
        response = self.http.getresponse()
        data = response.read()
        self.assertEqual(response.status, status, (path, data[:250]))
        self.assertIsNone(response.getheader("Location"), path)
        return response, data

    def get(self, path, **params):
        if params:
            path += "?" + urlencode(params)
        _, data = self.request(path)
        self.assertNotIn(b"urovo.com", data.lower(), path)
        return json.loads(data)

    def test_products_and_media(self):
        health = self.get("/api/health")
        self.assertEqual(health["status"], "ok")
        translations = self.get("/urovo-vi.json")
        for name in ("/urovo-vi.js", "/urovo-vi.css"):
            self.assertTrue(self.request(name)[1])
        categories = self.get("/api/categories")
        self.assertEqual(len(categories), health["categories"])
        actual = {cat["slug"]: set() for cat in categories}
        specs, photos, products = {}, [], set()
        first = self.get("/api/products", pageSize=7)
        self.assertEqual(health["products"], first["total"])
        for page in range(1, first["totalPages"] + 1):
            result = self.get("/api/products", page=page, pageSize=7)
            self.assertEqual(result["page"], page)
            for card in result["items"]:
                slug = card["slug"]
                self.assertNotIn(slug, products)
                products.add(slug)
                item = self.get("/api/products/" + slug)
                self.assertEqual({key: item[key] for key in card}, card)
                self.assertIn(item["cover"], item["images"])
                self.assertEqual([c["slug"] for c in item["categories"] if c["isPrimary"]],
                                 [card["primaryCategory"]])
                for c in item["categories"]:
                    actual[c["slug"]].add(slug)
                self.assertTrue(item["specifications"], slug)
                for row in item["specifications"]:
                    key = (slug, row["code"])
                    self.assertNotIn(key, specs)
                    self.assertTrue(row["value"].strip(), key)
                    specs[key] = row["value"]
                photos.extend(i["url"] for i in item["images"])
                photos.extend(a["imageUrl"] for a in item["accessories"])
        self.assertEqual(len(products), first["total"])
        for cat in categories:
            key = cat["slug"]
            self.assertEqual(len(actual[key]), cat["productCount"])
            results = self.get("/api/products", category=key, pageSize=100)
            self.assertEqual({x["slug"] for x in results["items"]}, actual[key])
        self.assertIn("k388-pro", actual["may-in"] & actual["thiet-bi-rfid"])
        self.check_source_values(products, specs)
        for path in set(photos):
            self.assertTrue(path.startswith("/uploads/urovo/"), path)
            key = re.search(r"-([0-9a-f]{12})\.\w+$", path)
            self.assertIsNotNone(key, path)
            self.assertTrue(translations[key[1]]["title"], path)
            response, _ = self.request(path, method="HEAD")
            self.assertTrue(response.getheader("Content-Type").startswith("image/"), path)
            self.assertGreater(int(response.getheader("Content-Length")), 0, path)
        print(f"\n{len(products)} sản phẩm, {len(categories)} danh mục, {len(specs)} thông số,"
              f" {len(photos)} liên kết tới {len(set(photos))} ảnh cục bộ.")

    def check_source_values(self, products, specs):
        # Đối chiếu độc lập các ô có đơn vị, kể cả số 0 và cấu hình nhiều phiên bản.
        with zipfile.ZipFile(ROOT / "Dữ liệu nền Mobile Computers - hoàn thiện.xlsx") as workbook:
            sheets, shared = sheet_map(workbook), load_shared_strings(workbook)
            def rows(sheet):
                return read_sheet(workbook, sheets[sheet], shared)
            slugs = {row["Tên model"]: row["Slug"] for row in rows("SanPham")}
            codes = {row["Tên hiển thị"]: row["Mã"] for row in rows("ThuocTinh")}
            self.assertEqual(set(slugs.values()), products)
            expected = {}
            for row in rows("ThongSo"):
                slug = slugs[row.pop("Tên model")]
                for header, value in row.items():
                    if value:
                        name = re.sub(r" \([^()]+\)$", "", header)
                        expected[slug, codes[name]] = value
        extra = json.loads((ROOT / "database/additional_specs.json").read_text(encoding="utf8"))
        for slug, data in extra["products"].items():
            for code, value in data["specs"].items():
                expected.setdefault((slug, code), str(value))
        self.assertEqual(expected, specs)

    def test_search_and_filters(self):
        search = "/api/products"
        mobile = self.get(search, q="Máy tính di động")
        self.assertGreater(mobile["total"], 0)
        self.assertEqual(mobile, self.get(search, q="MAY TINH DI DONG"))
        self.assertEqual(self.get(search, q="dt610")["items"][0]["slug"], "dt610")
        self.assertEqual(self.get(search, q="%_")["items"], [])
        self.assertEqual(self.get(search, page=9999)["total"], self.get(search)["total"])
        self.assertEqual(self.get(search, page=9999)["items"], [])
        for category in ("", "may-tinh-di-dong", "may-in"):
            filters = self.get("/api/filters", category=category)
            self.assertTrue(filters)
            for field in filters:
                for option in field["options"]:
                    page = self.get(search, category=category, spec=field["code"], value=option["value"])
                    self.assertEqual(page["total"], option["productCount"], (field["code"], option))

    def test_contract(self):
        paths = self.get("/openapi/v1.json")["paths"]
        for route in ("health", "products", "products/{slug}", "categories", "filters"):
            self.assertIn("get", paths["/api/" + route])
        for query in ("page=0", "page=x", "pageSize=-1", "pageSize=101", "spec=os",
                      "value=Android", "q=" + ("a" * 121)):
            self.request("/api/products?" + query, 400)
        self.request("/api/products/mau-khong-ton-tai", 404)
        self.request("/api/products", 405, "POST")
        self.request("/database/seed.sql", 404)
        self.request("/.local/pg-reader", 404)


if __name__ == "__main__":
    unittest.main(verbosity=2)

