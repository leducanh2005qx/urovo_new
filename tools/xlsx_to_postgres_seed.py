#!/usr/bin/env python3
"""Convert the UROVO workbook into an idempotent PostgreSQL seed script.

The converter uses only the Python standard library, so it does not require
Excel, pandas, or openpyxl. It preserves raw specification text and also emits
numeric values where a specification cell is a simple number.
"""

from __future__ import annotations

import argparse
import json
import re
import unicodedata
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET


NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
REL_NS = {"r": "http://schemas.openxmlformats.org/package/2006/relationships"}
OFFICE_REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"


def sql(value: object | None) -> str:
    if value is None or value == "":
        return "NULL"
    text = str(value).replace("'", "''")
    return f"'{text}'"


def slugify(value: str) -> str:
    value = value.strip().lower().replace("đ", "d").replace("Đ", "D")
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    value = re.sub(r"[^a-z0-9]+", "-", value).strip("-")
    return value or "item"


def column_number(cell_ref: str) -> int:
    letters = re.match(r"[A-Z]+", cell_ref).group(0)
    result = 0
    for letter in letters:
        result = result * 26 + ord(letter) - ord("A") + 1
    return result


def load_shared_strings(zf: zipfile.ZipFile) -> list[str]:
    root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
    return ["".join(node.text or "" for node in si.findall(".//m:t", NS)) for si in root.findall("m:si", NS)]


def cell_value(cell: ET.Element, shared: list[str]) -> str:
    cell_type = cell.attrib.get("t")
    if cell_type == "inlineStr":
        return "".join(node.text or "" for node in cell.findall(".//m:t", NS))
    value = cell.find("m:v", NS)
    if value is None:
        return ""
    if cell_type == "s":
        return shared[int(value.text)]
    return value.text or ""


def sheet_map(zf: zipfile.ZipFile) -> dict[str, str]:
    workbook = ET.fromstring(zf.read("xl/workbook.xml"))
    rels = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
    targets = {rel.attrib["Id"]: rel.attrib["Target"] for rel in rels.findall("r:Relationship", REL_NS)}
    result = {}
    for sheet in workbook.findall(".//m:sheet", NS):
        rid = sheet.attrib[f"{{{OFFICE_REL_NS}}}id"]
        target = targets[rid]
        result[sheet.attrib["name"]] = target if target.startswith("xl/") else f"xl/{target}"
    return result


def read_sheet(zf: zipfile.ZipFile, path: str, shared: list[str]) -> list[dict[str, str]]:
    root = ET.fromstring(zf.read(path))
    rows: list[dict[str, str]] = []
    for row in root.findall(".//m:sheetData/m:row", NS):
        values: dict[str, str] = {}
        for cell in row.findall("m:c", NS):
            ref = cell.attrib["r"]
            letters = re.match(r"[A-Z]+", ref).group(0)
            values[letters] = cell_value(cell, shared)
        rows.append(values)
    if not rows:
        return []
    headers = rows[0]
    return [{headers[key]: value for key, value in row.items() if key in headers} for row in rows[1:]]


def simple_number(value: str) -> str | None:
    if re.fullmatch(r"-?\d+(?:\.\d+)?", value.strip()):
        return value.strip()
    return None


def emit_seed(workbook: Path, supplement: Path | None = None) -> str:
    with zipfile.ZipFile(workbook) as zf:
        shared = load_shared_strings(zf)
        paths = sheet_map(zf)
        products = read_sheet(zf, paths["SanPham"], shared)
        specs = read_sheet(zf, paths["ThongSo"], shared)
        attributes = read_sheet(zf, paths["ThuocTinh"], shared)
        assets = read_sheet(zf, paths["AnhTaiLieu"], shared)
        accessories = read_sheet(zf, paths["PhuKien"], shared)

    by_model = {row["Tên model"]: row for row in products}
    extra = json.loads(supplement.read_text(encoding="utf-8")) if supplement else {}
    # A field can migrate from the supplement to the workbook without being redefined.
    workbook_codes = {field["Mã"] for field in attributes}
    attributes.extend(field for field in extra.get("fields", []) if field["Mã"] not in workbook_codes)
    # Excel uses both "RAM (GB)" and "RAM"-style headers.
    headers = {}
    numeric_codes = set()
    for field in attributes:
        name, code, unit = field["Tên hiển thị"], field["Mã"], field.get("Đơn vị")
        headers[name] = code
        if unit:
            headers[f"{name} ({unit})"] = code
        if unit in {"GHz", "GB", "inch", "mAh", "g", "m", "MP"}:
            numeric_codes.add(code)

    values = {}
    for row in specs:
        slug = by_model[row["Tên model"]]["Slug"]
        if slug in values:
            raise ValueError(f"Trùng dòng thông số của {slug}")
        values[slug] = {}
        for header, raw in row.items():
            if header == "Tên model" or not raw:
                continue
            if header not in headers:
                raise ValueError(f"Chưa khai báo thuộc tính {header!r} của {slug}")
            values[slug][headers[header]] = raw

    if supplement:
        valid_codes = {field["Mã"] for field in attributes}
        for product in products:
            slug = product["Slug"]
            if slug not in extra["products"]:
                continue
            entry = extra["products"][slug]
            if entry["source"] != product["Nguồn"]:
                raise ValueError(f"Nguồn đã đổi, cần đối chiếu lại {slug}")
            for code, raw in entry["specs"].items():
                if code not in valid_codes or raw is None or not str(raw).strip():
                    raise ValueError(f"Thông số không hợp lệ {slug}/{code}")
                # An explicit value in an updated workbook takes precedence.
                values.setdefault(slug, {}).setdefault(code, str(raw))
    for product in products:
        if product.get("Trạng thái") == "Mới có tên và link" and values.get(product["Slug"]):
            product["Trạng thái"] = "Có thông số"
    lines = [
        "-- Generated from: " + workbook.name + (f" + {supplement.name}" if supplement else ""),
        "-- Re-run the converter after updating the workbook.",
        "BEGIN;",
        "SET TIME ZONE 'UTC';",
        "",
        "-- Categories",
    ]

    category_names: set[str] = set()
    for row in products:
        category_names.update(part.strip() for part in row.get("Danh mục", "").split(";") if part.strip())
    for name in sorted(category_names):
        lines.append(
            "INSERT INTO categories (slug, name) VALUES "
            f"({sql(slugify(name))}, {sql(name)}) "
            "ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name;"
        )

    lines += ["", "-- Products"]
    for row in products:
        lines.append(
            "INSERT INTO products (model, slug, device_type, label, short_description, official_url, status) VALUES "
            f"({sql(row.get('Tên model'))}, {sql(row.get('Slug'))}, {sql(row.get('Kiểu máy'))}, "
            f"{sql(row.get('Nhãn'))}, {sql(row.get('Mô tả ngắn'))}, {sql(row.get('Nguồn'))}, {sql(row.get('Trạng thái'))}) "
            "ON CONFLICT (slug) DO UPDATE SET "
            "model = EXCLUDED.model, device_type = EXCLUDED.device_type, label = EXCLUDED.label, "
            "short_description = EXCLUDED.short_description, official_url = EXCLUDED.official_url, "
            "status = EXCLUDED.status;"
        )

    lines += ["", "-- Product categories and primary product-page sources"]
    for row in products:
        model = row.get("Tên model", "")
        for index, category in enumerate(part.strip() for part in row.get("Danh mục", "").split(";") if part.strip()):
            lines.append(
                "INSERT INTO product_categories (product_id, category_id, is_primary) "
                "SELECT p.id, c.id, " + ("TRUE" if index == 0 else "FALSE") + " "
                f"FROM products p JOIN categories c ON c.slug = {sql(slugify(category))} "
                f"WHERE p.slug = {sql(row.get('Slug'))} "
                "ON CONFLICT (product_id, category_id) DO UPDATE SET is_primary = EXCLUDED.is_primary;"
            )
        if row.get("Nguồn"):
            lines.append(
                "INSERT INTO sources (url, source_type) VALUES "
                f"({sql(row['Nguồn'])}, 'product_page') ON CONFLICT (url) DO NOTHING;"
            )
            lines.append(
                "INSERT INTO product_sources (product_id, source_id, source_role) "
                "SELECT p.id, s.id, 'product_page' FROM products p JOIN sources s ON s.url = "
                f"{sql(row['Nguồn'])} WHERE p.slug = {sql(row.get('Slug'))} "
                "ON CONFLICT DO NOTHING;"
            )

    lines += ["", "-- Specification definitions"]
    for order, row in enumerate(attributes):
        filterable = str(row.get("Dùng để lọc", "0")).strip() == "1"
        value_type = "numeric" if row["Mã"] in numeric_codes else "text"
        lines.append(
            "INSERT INTO spec_definitions (code, display_name, unit, group_name, value_type, filterable, sort_order) VALUES "
            f"({sql(row.get('Mã'))}, {sql(row.get('Tên hiển thị'))}, {sql(row.get('Đơn vị'))}, "
            f"{sql(row.get('Nhóm'))}, {sql(value_type)}, {'TRUE' if filterable else 'FALSE'}, {order}) "
            "ON CONFLICT (code) DO UPDATE SET display_name = EXCLUDED.display_name, unit = EXCLUDED.unit, "
            "group_name = EXCLUDED.group_name, value_type = EXCLUDED.value_type, filterable = EXCLUDED.filterable, "
            "sort_order = EXCLUDED.sort_order;"
        )

    lines += ["", "-- Product specifications"]
    for product in products:
        for code, raw in values.get(product["Slug"], {}).items():
            numeric = simple_number(raw) if code in numeric_codes else None
            value_text = None if numeric else raw
            value_numeric = numeric
            lines.append(
                "INSERT INTO product_spec_values (product_id, spec_id, raw_value, value_text, value_numeric, source_id) "
                "SELECT p.id, d.id, "
                f"{sql(raw)}, {sql(value_text)}, {value_numeric or 'NULL'}, s.id "
                "FROM products p JOIN spec_definitions d ON d.code = "
                f"{sql(code)} LEFT JOIN sources s ON s.url = {sql(product.get('Nguồn'))} "
                f"WHERE p.slug = {sql(product.get('Slug'))} "
                "ON CONFLICT (product_id, spec_id) DO UPDATE SET raw_value = EXCLUDED.raw_value, "
                "value_text = EXCLUDED.value_text, value_numeric = EXCLUDED.value_numeric, source_id = EXCLUDED.source_id;"
            )

    lines += ["", "-- Images, documents and other product assets"]
    for order, row in enumerate(assets):
        product = by_model.get(row.get("Tên model", ""), {})
        if not product or not row.get("Link gốc"):
            continue
        lines.append(
            "INSERT INTO sources (url, source_type) VALUES "
            f"({sql(row['Link gốc'])}, 'asset') ON CONFLICT (url) DO NOTHING;"
        )
        lines.append(
            "INSERT INTO product_assets (product_id, asset_type, title, description, source_url, source_id, sort_order) "
            "SELECT p.id, "
            f"{sql(row.get('Loại'))}, {sql(row.get('Nội dung'))}, {sql(row.get('Nội dung'))}, "
            f"{sql(row.get('Link gốc'))}, s.id, {order} FROM products p JOIN sources s ON s.url = "
            f"{sql(row.get('Link gốc'))} WHERE p.slug = {sql(product.get('Slug'))} "
            "ON CONFLICT (product_id, source_url) DO UPDATE SET asset_type = EXCLUDED.asset_type, "
            "title = EXCLUDED.title, description = EXCLUDED.description, source_id = EXCLUDED.source_id, "
            "sort_order = EXCLUDED.sort_order;"
        )

    lines += ["", "-- Accessories"]
    accessory_slugs: dict[str, str] = {}
    for row in accessories:
        name = row.get("Phụ kiện", "").strip()
        if not name:
            continue
        accessory_slugs.setdefault(name, slugify(name))
    for name, slug in sorted(accessory_slugs.items()):
        lines.append(
            "INSERT INTO accessories (slug, display_name) VALUES "
            f"({sql(slug)}, {sql(name)}) ON CONFLICT (slug) DO UPDATE SET display_name = EXCLUDED.display_name;"
        )
    for order, row in enumerate(accessories):
        product = by_model.get(row.get("Tên model", ""), {})
        name = row.get("Phụ kiện", "").strip()
        if not product or not name:
            continue
        relation = {"Kèm máy": "included", "Tùy chọn": "optional"}.get(row.get("Kèm máy / Tùy chọn", ""), "unknown")
        image_url = row.get("Link ảnh") or None
        if image_url:
            lines.append(
                "INSERT INTO sources (url, source_type) VALUES "
                f"({sql(image_url)}, 'accessory_image') ON CONFLICT (url) DO NOTHING;"
            )
        lines.append(
            "INSERT INTO product_accessories (product_id, accessory_id, relation_type, image_url, source_id, sort_order) "
            "SELECT p.id, a.id, "
            f"{sql(relation)}, {sql(image_url)}, s.id, {order} FROM products p "
            f"JOIN accessories a ON a.slug = {sql(accessory_slugs[name])} "
            f"LEFT JOIN sources s ON s.url = {sql(image_url)} WHERE p.slug = {sql(product.get('Slug'))} "
            "ON CONFLICT (product_id, accessory_id) DO UPDATE SET relation_type = EXCLUDED.relation_type, "
            "image_url = EXCLUDED.image_url, source_id = EXCLUDED.source_id, sort_order = EXCLUDED.sort_order;"
        )

    lines += ["", "COMMIT;", ""]
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--xlsx", required=True, type=Path, help="Completed UROVO workbook")
    parser.add_argument("--output", type=Path, default=Path("database/seed.sql"))
    parser.add_argument("--supplement", type=Path, help="Thông số bổ sung từ các trang sản phẩm")
    args = parser.parse_args()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(emit_seed(args.xlsx, args.supplement), encoding="utf-8")
    print(f"Created {args.output}")


if __name__ == "__main__":
    main()
