"""Khởi chạy PostgreSQL và API UROVO trên máy phát triển."""
import argparse
import http.client
import json
import os
import secrets
import shutil
import subprocess
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]


def run(*args):
    subprocess.run(args, cwd=ROOT, check=True)


def prepare_frontend():
    frontend = ROOT / "frontend"
    manifest = frontend / "package-lock.json"
    output = frontend / "dist" / "index.html"
    sources = [manifest, frontend / "package.json", frontend / "vite.config.ts", frontend / "tsconfig.json"]
    sources.append(frontend / "index.html")
    sources.extend(p for folder in ("site", "admin", "public") for p in (frontend / folder).rglob("*") if p.is_file())
    admin = frontend / "dist" / "admin" / "index.html"
    if output.exists() and admin.exists() and all(p.stat().st_mtime <= output.stat().st_mtime for p in sources):
        return
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    if not npm:
        raise SystemExit("Cần Node.js và npm để đóng gói trang giới thiệu và quản trị.")
    installed = frontend / "node_modules" / ".package-lock.json"
    if not installed.exists() or installed.stat().st_mtime < manifest.stat().st_mtime:
        subprocess.run([npm, "ci", "--include=dev", "--no-audit", "--no-fund"], cwd=frontend, check=True)
    subprocess.run([npm, "run", "build"], cwd=frontend, check=True)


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
            print(f"Trang giới thiệu UROVO đang chạy tại {address}/")
            print(f"Trang quản trị tại {address}/admin")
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
    for name in ("pg-owner", "pg-reader", "pg-writer", "admin-password"):
        path = local / name
        if not path.exists():
            with path.open("x", encoding="ascii") as key:
                key.write(secrets.token_urlsafe(32))
        elif not path.read_text(encoding="ascii").strip():
            raise SystemExit(f"Tệp mật khẩu bị trống {path}")

    run("docker", "compose", "up", "-d", "--wait", "db")
    psql = ["docker", "compose", "exec", "-T", "db", "psql", "-X", "-q", "-v", "ON_ERROR_STOP=1",
            "-U", "urovo_owner", "-d", "urovo_catalog"]
    run(*psql, "-f", "/catalog/dev-admin.sql")
    if args.reload:
        run(*psql, "-f", "/catalog/api.sql", "-f", "/catalog/seed.sql", "-f", "/catalog/local_images.sql")
    run(*psql, "-f", "/catalog/check_api.sql")
    if not args.db_only:
        prepare_frontend()
        if not api_running():
            run("dotnet", "run", "--project", "backend/Urovo.Api.csproj")


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as error:
        raise SystemExit(error.returncode)
    except KeyboardInterrupt:
        raise SystemExit(130)

