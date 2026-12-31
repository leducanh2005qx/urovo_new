"""Đối chiếu thư viện ảnh với tệp, SQL, lớp chữ và giao diện mà không cần máy chủ."""
import hashlib
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"


def read(name):
    return (ROOT / name).read_text(encoding="utf-8")


class LibraryTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        rows = json.loads(read("database/urovo_images.json"))["images"]
        cls.images = {row["storage_url"]: row for row in rows}
        cls.translations = json.loads(read("public/urovo-vi.json"))

    def test_files_and_translations(self):
        # Các bí danh nguồn có thể dùng cùng tệp, mỗi tệp chỉ có một khóa dịch.
        keys = set()
        for url, row in self.images.items():
            self.assertTrue(url.startswith("/uploads/urovo/"), url)
            file = (PUBLIC / url.lstrip("/")).resolve()
            self.assertTrue(file.is_relative_to((PUBLIC / "uploads/urovo").resolve()))
            data = file.read_bytes()
            digest = hashlib.sha256(data).hexdigest()
            self.assertEqual(row["bytes"], len(data), url)
            self.assertEqual(row["sha256"], digest, url)
            key = digest[:12]
            self.assertTrue(file.stem.endswith("-" + key), url)
            self.assertNotIn(key, keys)
            keys.add(key)
            self.assertTrue(self.translations[key]["title"], url)
            if file.suffix == ".webp":
                self.assertEqual(data[:4], b"RIFF", url)
                self.assertEqual(data[8:12], b"WEBP", url)
        self.assertEqual(set(self.translations), keys)

    def test_gallery(self):
        html = read("anh-urovo.html")

        def embedded(label):
            start = '<script type="application/json" id="' + label + '">'
            return json.loads(html.split(start, 1)[1].split("</script>", 1)[0])

        urls = {item["url"] for item in embedded("images")}
        self.assertEqual(urls, {"public" + url for url in self.images})
        self.assertEqual(embedded("translations"), self.translations)

    def test_references(self):
        # Thư viện trang chủ dùng tiền tố chung, SQL và trang quản trị dùng URL đầy đủ.
        artwork = re.findall(r"site\s*\+\s*'([^']+)'", read("frontend/site/art.ts"))
        self.assertTrue(artwork)
        for name in artwork:
            self.assertIn("/uploads/urovo/site/" + name, self.images)
        for file in ("database/local_images.sql", "frontend/admin/src/main.tsx",
                     "frontend/admin/src/api.ts"):
            urls = re.findall(r"""['"](/uploads/urovo/[^'"]+\.\w+)['"]""", read(file))
            self.assertTrue(urls, file)
            for url in urls:
                self.assertIn(url, self.images, file)

    def test_migration(self):
        sql = read("database/migrations/003_webp.sql")
        rows = sql.split("FROM STDIN;\n", 1)[1].split("\n\\.", 1)[0].splitlines()
        self.assertTrue(rows)
        for line in rows:
            old, new = line.split("\t")
            self.assertNotIn(old, self.images)
            self.assertIn(new, self.images)
            self.assertTrue(new.endswith(".webp"))
            self.assertTrue(Path(old).stem.endswith(self.images[new]["original_sha256"][:12]))


if __name__ == "__main__":
    unittest.main(verbosity=2)
