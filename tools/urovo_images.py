"""Collect original UROVO images from public pages and the local product workbook."""
import argparse
import base64
import concurrent.futures as cf
import hashlib
import json
import re
import subprocess
import time
import zipfile
from html import unescape
from html.parser import HTMLParser
from io import BytesIO
from pathlib import Path
from urllib.parse import urljoin, urlsplit, quote, unquote
from xml.etree import ElementTree as ET

from PIL import Image

from xlsx_to_postgres_seed import load_shared_strings, read_sheet, sheet_map, slugify, sql

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://www.urovo.com/"
HOSTS = {"www.urovo.com", "en.urovo.com", "wdcdn.qpic.cn", "en-urovo.oss-ap-southeast-1.aliyuncs.com"}
IMAGE = re.compile(r"\.(?:jpe?g|jfif|gif|png|webp|avif|svg|bmp|ico|tiff?)$", re.I)
PAGE = re.compile(r"^/(?:products|industries|software|support|resources|careers|about|esg|partners|tech-partner|contact|news|videos|blog|customer-stories|privacy-policy|terms-use|cookie-policy)(?:/[\w-]+)*/?$")


def site_url(base, href, *, image=False):
    parts = urlsplit(urljoin(base, href.strip()))
    host = parts.netloc.lower()
    if host == "urovo.com":
        host = "www.urovo.com"
    if host not in HOSTS or parts.scheme not in ("https", "http") or (not image and host != "www.urovo.com"):
        return ""
    path = quote(parts.path, safe="/%._~+-(),@!$&';=")
    query = parts.query
    if host == "www.urovo.com" and IMAGE.search(path) and "/styles/" not in path:
        query = ""
    return "https://" + host + path + ("?" + query if query else "")


def fetch(url, limit=12):
    if urlsplit(url).netloc not in HOSTS or not url.startswith("https://"):
        raise ValueError("outside UROVO image hosts")
    cmd = ["curl", "-fsS", "--compressed", "--globoff", "--connect-timeout", "10",
           "--max-time", "180" if limit > 12 else "55", "--max-filesize", str(limit * 1024**2),
           "--write-out", r"\n%{http_code} %{redirect_url}", "--", url]
    for attempt in range(3):
        response = subprocess.run(cmd, capture_output=True)
        data, footer = response.stdout.rsplit(b"\n", 1)
        status, _, redirect = footer.decode().partition(" ")
        if not response.returncode and status == "200" and data:
            return data
        if status in ("301", "302", "303", "307", "308") and redirect:
            url = site_url(url, redirect, image=True)
            if not url:
                raise ValueError("external redirect")
            cmd[-1] = url
        elif (status in ("000", "408", "429", "500", "502", "503", "504")
              or response.returncode in (18, 28, 56)) and attempt < 2:
            time.sleep((6 if status == "429" else 1) * (attempt + 1))
        else:
            raise ValueError("HTTP " + status + " " + response.stderr.decode(errors="replace").strip())
    raise ValueError("too many redirects")


def workbook(path):
    with zipfile.ZipFile(path) as book:
        shared, sheets = load_shared_strings(book), sheet_map(book)
        return [read_sheet(book, sheets[s], shared) for s in ("SanPham", "AnhTaiLieu", "PhuKien")]


def cache_path(cache, url):
    return cache / hashlib.sha256(url.encode()).hexdigest()


class Links(HTMLParser):
    def __init__(self, base):
        super().__init__()
        self.base, self.links = base, set()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "script" and "/themes/custom/urovo/" in a.get("src", ""):
            script = site_url(self.base, a["src"])
            if urlsplit(script).path.endswith(".js"):
                self.links.add(script)
        if tag not in ("a", "link") or not a.get("href"):
            return
        link = site_url(self.base, a["href"])
        if not link:
            return
        path = urlsplit(link)
        if tag == "link" and "stylesheet" in a.get("rel", "") and path.path.endswith(".css"):
            self.links.add(link)
        aliases = {"/contact-us", "/about-urovo", "/developers", "/product-security", "/security-patch-support"}
        if tag == "a" and (PAGE.fullmatch(path.path) or path.path in aliases):
            self.links.add(link.partition("?")[0].rstrip("/"))
            if re.fullmatch(r"page=\d{1,3}", path.query):
                self.links.add(link)


def crawl(cache, products):
    sitemap = cache / "sitemap.xml"
    if not sitemap.exists():
        sitemap.write_bytes(fetch(SITE + "sitemap.xml"))
    urls = [e.text for e in ET.parse(sitemap).iterfind(".//{*}loc") if e.text.startswith(SITE)]
    todo = dict.fromkeys([SITE, *(p["Nguồn"] for p in products), *urls])
    pages, errors = {}, {}

    def visit(url):
        dest = cache_path(cache, url)
        data = dest.read_bytes() if dest.exists() else fetch(url)
        ext = Path(urlsplit(url).path).suffix
        if (ext in (".css", ".js")) == (b"<html" in data[:800].lower()):
            raise ValueError("wrong document type")
        if not dest.exists():
            dest.write_bytes(data)
        if ext in (".css", ".js"):
            return ext[1:], set()
        parser = Links(url)
        parser.feed(data.decode("utf-8"))
        return "html", parser.links

    print("sitemap", len(urls), "initial", len(todo))
    with cf.ThreadPoolExecutor(4) as pool:
        while todo:
            if len(pages) + len(todo) > 800:
                raise ValueError("check link discovery")
            following = set()
            jobs = {pool.submit(visit, u): u for u in todo}
            for job in cf.as_completed(jobs):
                u = jobs[job]
                try:
                    kind, links = job.result()
                    pages[u] = kind
                    following.update(links)
                except Exception as exc:
                    errors[u] = str(exc)
                    print("error", u[:120], str(exc)[:160])
                if len(pages) % 30 == 0:
                    print("read", len(pages))
            todo = sorted(following - pages.keys() - errors.keys())
            print("more pages or stylesheets", len(todo))
    (cache / "pages.json").write_text(json.dumps(dict(sorted(pages.items())), indent=1))
    (cache / "errors.json").write_text(json.dumps(errors, indent=1))
    print("pages", list(pages.values()).count("html"), "stylesheets", list(pages.values()).count("css"), "failed", len(errors))


def index_product(url, source, models, add):
    # Exclude the site-wide product menu, footer and links to other products.
    cover = re.search(r'<meta property="og:image" content="([^"]+)"', source)
    if cover:
        add(site_url(url, unescape(cover[1])), url, "products", "", models, "Ảnh đại diện")
    body = source.split("</header>", 1)[-1].split('<footer id="footer"', 1)[0]
    for i, tag in enumerate(re.finditer(r"<img\b[^>]+>", body)):
        fields = dict(re.findall(r'\b([\w:-]+)="([^"]*)"', tag[0]))
        src = site_url(url, unescape(fields.get("src", "")), image=True)
        title = unescape(fields.get("alt", "")).strip()
        if not IMAGE.search(urlsplit(src).path):
            continue
        role = "Banner" if i == 0 else "Tính năng"
        if "product-resources__image" in body[max(0, tag.start()-180):tag.start()] or "/products/accessories/" in src:
            role = "Phụ kiện"
            label = re.search(r"<h3>\s*([^<]+)</h3>", body[tag.end():tag.end()+450])
            if label:
                title = unescape(label[1]).strip()
        add(src, url, "products", title, models, role)


def discover(cache, products, assets, accessories):
    # One URL can be shared by several product models or several sections.
    by_name = {p["Tên model"]: p["Slug"] for p in products}
    slugs = {}
    for p in products:
        slugs.setdefault(p["Nguồn"], []).append(p["Slug"])
    slugs[SITE + "products/mobile-printers/k388-pro"] = ["k388-pro"]
    urls = {}

    def add(url, page, group, title="", models=(), role=""):
        if not url:
            return
        row = urls.setdefault(url, {"pages": set(), "group": group, "title": title, "products": {}})
        row["pages"].add(page)
        if title and not row["title"]:
            row["title"] = title
        for slug in models:
            row["products"].setdefault(slug, (role, title))

    for row in assets:
        if IMAGE.search(row["Link gốc"]):
            add(row["Link gốc"], "Excel/AnhTaiLieu", "products", row["Nội dung"],
                [by_name[row["Tên model"]]], row["Loại"])
    for row in accessories:
        if row["Link ảnh"]:
            add(row["Link ảnh"], "Excel/PhuKien", "products", row["Phụ kiện"],
                [by_name[row["Tên model"]]], "Phụ kiện")

    pages = json.loads((cache / "pages.json").read_text())
    for u in sorted(pages, key=lambda u: u not in slugs):
        page = cache_path(cache, u).read_text(encoding="utf-8")
        group = urlsplit(u).path.split("/")[1] or "homepage"
        if pages[u] in ("css", "js"):
            group = "ui"
        # Original image files are in src. Drupal's srcset contains resized WebP copies.
        refs = re.findall(r"""(?:src|poster|href|data-src|data-background)=["']([^'"]+)["']""", page)
        refs += re.findall(r'<meta [^>]*(?:og:image|twitter:image)" content="([^"]+)"', page)
        refs += re.findall(r"""url\(\s*["']?([^'")]+)""", page)
        for ref in refs:
            if ref.startswith("data:") or not (IMAGE.search(ref.partition("?")[0]) or "wdcdn.qpic.cn/" in ref):
                continue
            url = site_url(u, unescape(ref), image=True)
            add(url, u, group)
        if u in slugs:
            index_product(u, page, slugs[u], add)
        if u == SITE:
            for link, src in re.findall(r'<a class="uh-product-card" href="([^"]+)">\s*<img [^>]*?src="([^"]+)"', page):
                target = site_url(u, link)
                if target in slugs:
                    add(site_url(u, unescape(src)), u, "products", "", slugs[target], "Ảnh menu")
    return urls


def get_images(cache, urls):
    files = cache / "originals"
    files.mkdir(exist_ok=True)
    errors = {}

    def download(url):
        dest = cache_path(files, url)
        if dest.is_file():
            return dest.stat().st_size
        blob = fetch(url, 50)
        if urlsplit(url).path.endswith(".svg"):
            if ET.fromstring(blob).tag.split("}")[-1] != "svg":
                raise ValueError("expected SVG")
        else:
            with Image.open(BytesIO(blob)) as im:
                im.verify()
        dest.write_bytes(blob)
        return len(blob)

    print("image URLs", len(urls))
    (cache / "urls.json").write_text(json.dumps(list(urls), indent=1))
    total = 0
    with cf.ThreadPoolExecutor(5) as pool:
        jobs = {pool.submit(download, url): url for url in urls}
        for i, f in enumerate(cf.as_completed(jobs), 1):
            try:
                total += f.result()
            except Exception as exc:
                errors[jobs[f]] = str(exc)
                if len(errors) < 12:
                    print("error", jobs[f][:145], str(exc)[:135])
            if i % 50 == 0:
                print(i, "of", len(urls), total // 10**6, "MB, failures", len(errors))
    (cache / "image_errors.json").write_text(json.dumps(errors, indent=1))
    print("downloaded", len(urls)-len(errors), "bytes", total, "failed", len(errors))


def embedded_icons(cache):
    icons = {}
    for url, kind in json.loads((cache / "pages.json").read_text()).items():
        page = cache_path(cache, url).read_text(encoding="utf-8")
        if kind == "css":
            for icon in re.findall(r'url\("data:image/svg\+xml,([^"]+)"\)', page):
                icons.setdefault(unquote(icon), set()).add(url)
        if kind != "html":
            continue
        depth = 0
        for match in re.finditer(r"<svg\b[^>]*>|</svg>", page):
            if depth == 0:
                start = match.start()
            if match[0] == "</svg>":
                depth -= 1
            elif not match[0].endswith("/>"):
                depth += 1
            if depth == 0:
                svg = page[start:match.end()]
                if "<path" in svg or re.search(r"<(g|circle|rect|line|polygon|polyline|image|ellipse)\b", svg):
                    if "xmlns=" not in svg.split(">")[0]:
                        svg = svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"', 1)
                    icons.setdefault(svg, set()).add(url)
    # The office map references other local SVGs. Keep it viewable offline.
    def reference(m):
        file = cache_path(cache / "originals", site_url(SITE, m[1]))
        return 'href="data:image/svg+xml;base64,' + base64.b64encode(file.read_bytes()).decode() + '"'

    for svg, pages in icons.items():
        data = re.sub(r'href="(/themes/custom/urovo/[^"]+\.svg)"', reference, svg)
        yield data.encode(), pages


ROLES = {"Ảnh đại diện": "cover", "Ảnh menu": "menu", "Banner": "banner",
         "Phụ kiện": "accessory", "Tính năng": "feature", "Ứng dụng": "application"}
MEDIA = ROOT / "public" / "uploads" / "urovo"


def image_details(data):
    # Some PNGs contain an embedded SVG logo in their C2PA metadata.
    if data.removeprefix(b"\xef\xbb\xbf").lstrip().startswith(b"<"):
        svg = ET.fromstring(data)
        if svg.tag.split("}")[-1] != "svg":
            raise ValueError("Invalid SVG root")
        for el in svg.iter():
            if el.tag.split("}")[-1].lower() in {"script", "foreignobject", "iframe"}:
                raise ValueError("active SVG")
            for key, value in el.items():
                if key.lower().startswith("on") or (key.endswith("href") and not value.startswith(("#", "data:image/"))):
                    raise ValueError("active or external SVG reference")
        return "svg", svg.get("viewBox", "")
    with Image.open(BytesIO(data)) as im:
        im.load()
        ext = {"PNG": "png", "JPEG": "jpg", "GIF": "gif", "WEBP": "webp", "ICO": "ico",
               "AVIF": "avif", "BMP": "bmp", "TIFF": "tif"}[im.format]
        return ext, f"{im.width} × {im.height}"


def optimized_images():
    """Tìm bản WebP đã duyệt bằng mã ảnh từ nguồn, kể cả khi URL nguồn đổi."""
    index = ROOT / "database/urovo_images.json"
    if not index.exists():
        return {}
    images = json.loads(index.read_text(encoding="utf-8"))["images"]
    fields = ("storage_url", "sha256", "size", "bytes", "original_sha256")
    return {
        item["original_sha256"]: {key: item[key] for key in fields}
        for item in images if item.get("original_sha256")
    }


def save_image(files, row, data, optimized=None):
    digest = hashlib.sha256(data).hexdigest()
    # Khi dựng lại thư viện, giữ đường dẫn WebP và khóa dịch đã dùng trong SQL.
    if digest not in files and optimized and digest in optimized:
        version = optimized[digest]
        path = (ROOT / "public" / version["storage_url"].lstrip("/")).resolve()
        # Dừng xuất toàn bộ thay vì ghi danh mục thiếu ảnh đã dùng trên website.
        if not path.is_relative_to(MEDIA.resolve()) or path.suffix != ".webp":
            raise RuntimeError(f"Đường dẫn không hợp lệ: {path}")
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != version["sha256"]:
            raise RuntimeError(f"Thiếu hoặc sai bản WebP: {path}")
        files[digest] = version
    if digest not in files:
        ext, size = image_details(data)
        if row["products"]:
            folder = next(iter(row["products"]))
            prefix = ROLES[row["products"][folder][0]]
        else:
            folder = "site/" + slugify(row["group"])
            prefix = "image"
        stem = slugify(unquote(Path(urlsplit(row["source_url"]).path).stem))[:52]
        filename = f"{prefix}-{stem}-{digest[:12]}.{ext}"
        path = MEDIA / folder / filename
        if not path.resolve().is_relative_to(MEDIA.resolve()):
            raise ValueError("unsafe output path")
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists():
            if path.read_bytes() != data:
                raise ValueError(f"local version differs: {path}")
        else:
            with path.open("xb") as out:
                out.write(data)
        files[digest] = {"storage_url": "/" + path.relative_to(ROOT / "public").as_posix(),
                         "sha256": digest, "size": size, "bytes": len(data)}
    row.update(files[digest])


GROUPS_VI = {
    "blog": "Bài viết", "customer-stories": "Câu chuyện khách hàng", "homepage": "Trang chủ",
    "ui": "Giao diện", "icons": "Biểu tượng", "industries": "Ngành nghề",
    "news": "Tin tức", "products": "Danh mục", "about": "Giới thiệu",
    "support": "Hỗ trợ", "software": "Phần mềm", "videos": "Phim giới thiệu",
    "esg": "Phát triển bền vững", "tech-partner": "Đối tác công nghệ",
    "product-security": "Bảo mật sản phẩm", "partners": "Đối tác", "contact": "Liên hệ",
    "resources": "Tài nguyên", "careers": "Tuyển dụng", "developers": "Lập trình viên",
    "errors-403": "Truy cập bị từ chối", "errors-404": "Không tìm thấy trang",
    "security-patch-support": "Bản vá bảo mật",
}
ROLES_VI = {"Ảnh menu": "Ảnh danh mục", "Banner": "Ảnh bìa"}


def localize(rows, products):
    data = json.loads((ROOT / "public/urovo-vi.json").read_text(encoding="utf-8"))
    models = {p["Slug"]: p["Tên model"] for p in products}
    missing = set()
    digests = {}
    for row in rows:
        key = row["sha256"][:12]
        if digests.setdefault(key, row["sha256"]) != row["sha256"]:
            raise ValueError(f"Ambiguous image ID {key}")
        group = GROUPS_VI.get(row["group"], "Ảnh khác")
        entry = data.get(key, {})
        if not entry:
            missing.add(key)
        for x, y, w, h, text, *theme in entry.get("layers", []):
            if not (0 <= x < x+w <= 100 and 0 <= y < y+h <= 100 and text.strip()
                    and (not theme or theme[0] in {"trang", "sang", "dam", "xanh"})):
                raise ValueError(f"Invalid translation layer {key}: {text}")
        labels = {}
        for slug, (role, _) in row["products"].items():
            kind = ROLES_VI.get(role, role)
            caption = entry.get("title", kind)
            labels[slug] = [kind, f"{models[slug]} · {caption}"]
        row["vi"] = {"group": group, "title": entry.get("title", group), "products": labels}
    if missing:
        print("Ảnh chưa có chú thích riêng:", len(missing), *sorted(missing)[:10])
    return data


def write_sql(rows):
    values = []
    seen = set()
    for order, row in enumerate(rows):
        for slug, (role, title) in row["vi"]["products"].items():
            # Keep source aliases in the JSON index, but show the same photo once per role.
            key = slug, role, row["storage_url"]
            if key in seen and not any(p.startswith("Excel/") for p in row["pages"]):
                continue
            seen.add(key)
            fields = [slug, role, title, row["source_url"], row["storage_url"]]
            rank = {"Ảnh đại diện": -3, "Ảnh danh mục": -2, "Ảnh bìa": -1}.get(role, order)
            values.append("(" + ", ".join(map(sql, fields)) + f", {rank})")
    if not values:
        raise ValueError("No product images")
    script = """-- Generated by tools/urovo_images.py. Run after database/seed.sql.
BEGIN;
SET LOCAL standard_conforming_strings = on;
CREATE TEMP TABLE urovo_local_images (
    slug text, kind text, title text, source_url text, storage_url text, position_no int,
    PRIMARY KEY (slug, source_url)
) ON COMMIT DROP;
INSERT INTO urovo_local_images VALUES
""" + ",\n".join(values) + """;

UPDATE product_accessories a SET storage_image_url = i.storage_url
FROM urovo_local_images i JOIN products p ON p.slug = i.slug
WHERE a.product_id = p.id AND a.image_url = i.source_url
  AND (a.storage_image_url IS NULL OR a.storage_image_url LIKE '/uploads/urovo/%');

INSERT INTO sources (url, source_type)
SELECT DISTINCT source_url, 'asset' FROM urovo_local_images
ON CONFLICT (url) DO NOTHING;

-- Keep photos without a matching accessory record as labelled product assets.
INSERT INTO product_assets (product_id, asset_type, title, source_url, storage_url, source_id, sort_order)
SELECT p.id, i.kind, i.title, i.source_url, i.storage_url, s.id, i.position_no
FROM urovo_local_images i
JOIN products p ON p.slug = i.slug
JOIN sources s ON s.url = i.source_url
WHERE NOT EXISTS (
    SELECT 1 FROM product_accessories a WHERE a.product_id = p.id AND a.image_url = i.source_url
)
ON CONFLICT (product_id, source_url) DO UPDATE SET storage_url = EXCLUDED.storage_url,
    asset_type = EXCLUDED.asset_type, title = EXCLUDED.title
WHERE product_assets.storage_url IS NULL OR product_assets.storage_url LIKE '/uploads/urovo/%';
COMMIT;
"""
    (ROOT / "database" / "local_images.sql").write_text(script, encoding="utf-8")


def write_gallery(rows, products, translations):
    # Carry only local paths and display labels in the offline viewer.
    models = {p["Slug"]: p["Tên model"] for p in products}
    images = {}
    for r in rows:
        url = r["storage_url"]
        vi = r["vi"]
        item = images.setdefault(url, {"url": "public" + url, "size": r["size"], "labels": []})
        # Standalone SVG images do not inherit CSS variables from their host page.
        if url.endswith(".svg") and r["group"] == "icons":
            icon = (ROOT / "public" / url.lstrip("/")).read_text(encoding="utf-8")
            if "var(--" in icon:
                item["icon"] = icon
        pairs = [(models[s], k, title) for s, (k, title) in vi["products"].items()]
        for label in pairs or [("", vi["group"], vi["title"])]:
            if label not in item["labels"]:
                item["labels"].append(label)
    template = Path(__file__).with_name("urovo_gallery.html").read_text(encoding="utf-8")
    for marker, value in [("{{IMAGES}}", list(images.values())), ("{{DATA_VI}}", translations)]:
        template = template.replace(marker, json.dumps(value, ensure_ascii=False).replace("<", r"\u003c"))
    for marker, ext in [("{{STYLE_VI}}", "css"), ("{{SCRIPT_VI}}", "js")]:
        template = template.replace(marker, (ROOT / f"public/urovo-vi.{ext}").read_text(encoding="utf-8"))
    (ROOT / "anh-urovo.html").write_text(template, encoding="utf-8")


def write_catalog(report, products):
    rows = report["images"]
    translations = localize(rows, products)
    write_sql(rows)
    write_gallery(rows, products, translations)
    (ROOT / "database/urovo_images.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")


def publish(cache, urls, products):
    files, rows, failed = {}, [], {}
    optimized = optimized_images()
    log = cache / "image_errors.json"
    errors = json.loads(log.read_text()) if log.is_file() else {}
    for url, row in urls.items():
        path = cache_path(cache / "originals", url)
        row.update(source_url=url, pages=sorted(row["pages"]))
        if not path.is_file():
            failed[url] = {"error": errors.get(url, "missing"), **row}
            continue
        try:
            save_image(files, row, path.read_bytes(), optimized)
        except (ValueError, OSError, ET.ParseError) as exc:
            failed[url] = {"error": str(exc), **row}
            continue
        rows.append(row)
    for data, pages in embedded_icons(cache):
        row = {"source_url": "", "pages": sorted(pages), "group": "icons", "products": {}, "title": "SVG"}
        save_image(files, row, data)
        rows.append(row)
    report = {"images": rows, "failed": failed, "pages_failed": json.loads((cache / "errors.json").read_text())}
    write_catalog(report, products)
    print("unique", len(files), "bytes", sum(f["bytes"] for f in files.values()), "records", len(rows),
          "failed", len(failed))
    for u, r in list(failed.items())[:8]:
        print(u[:115], r["error"][:115])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["crawl", "download", "publish", "localize"])
    parser.add_argument("--cache", type=Path)
    parser.add_argument("--xlsx", type=Path, required=True)
    args = parser.parse_args()
    products, assets, accessories = workbook(args.xlsx)
    if args.action == "localize":
        report = json.loads((ROOT / "database/urovo_images.json").read_text(encoding="utf-8"))
        write_catalog(report, products)
        return
    if not args.cache:
        parser.error("--cache is required to collect images")
    args.cache.mkdir(parents=True, exist_ok=True)
    if args.action == "crawl":
        crawl(args.cache, products)
    elif args.action == "download":
        get_images(args.cache, discover(args.cache, products, assets, accessories))
    else:
        publish(args.cache, discover(args.cache, products, assets, accessories), products)


if __name__ == "__main__":
    main()
