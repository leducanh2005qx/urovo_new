"""Khởi chạy PostgreSQL và API UROVO trên máy phát triển."""
import argparse
import http.client
import json
import os
import secrets
import subprocess
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]


def run(*args):
    subprocess.run(args, cwd=ROOT, check=True)


def api_running():
    address = os.getenv("ASPNETCORE_URLS", "http://127.0.0.1:5080")
    if ";" in address:
        return False
    url = urlsplit(address)
    if url.scheme != "http" or url.hostname not in ("127.0.0.1", "localhost"):
        return False
    client = http.client.HTTPConnection(url.hostname, url.port, timeout=3)
    try:
        client.request("GET", "/api/health")
        response = client.getresponse()
        health = json.loads(response.read(4096))
        if response.status == 200 and isinstance(health, dict) and health.get("status") == "ok" \
                and "productsWithSpecs" in health:
            print(f"API UROVO đang chạy tại {address}/api/products")
            return True
    except (OSError, ValueError, http.client.HTTPException):
        pass
    finally:
        client.close()
    return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db-only", action="store_true", help="Chỉ khởi động và kiểm tra PostgreSQL")
    parser.add_argument("--reload", action="store_true", help="Cập nhật lại dữ liệu và liên kết ảnh từ SQL")
    args = parser.parse_args()
    local = ROOT / ".local"
    local.mkdir(exist_ok=True, mode=0o700)
    for name in ("pg-owner", "pg-reader"):
        path = local / name
        if not path.exists():
   