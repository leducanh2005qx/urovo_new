# UROVO PostgreSQL catalog

The catalog is split into stable core tables (`products`, `categories`, `sources`) and extensible tables for specifications, assets, and accessories. A product can have multiple categories, and new specification fields can be added through `spec_definitions` without changing the product table.

## Create and load locally

```bash
createdb urovo_catalog
psql -v ON_ERROR_STOP=1 -d urovo_catalog -f database/schema.sql
psql -v ON_ERROR_STOP=1 -d urovo_catalog -f database/seed.sql
psql -v ON_ERROR_STOP=1 -d urovo_catalog -f database/local_images.sql
psql -v ON_ERROR_STOP=1 -d urovo_catalog -f database/api.sql
psql -v ON_ERROR_STOP=1 -d urovo_catalog -f database/migrations/002_admin.sql
psql -v ON_ERROR_STOP=1 -d urovo_catalog -f database/check_api.sql
psql -v ON_ERROR_STOP=1 -d urovo_catalog -f database/validate.sql
```

Khi dùng Docker Desktop, xem [lệnh khởi động API](../README.md#chạy-trên-máy-phát-triển). Hai tệp `init-dev.sql` và `dev-admin.sql` dùng riêng cho Docker Compose. Với máy chủ riêng, tạo hai vai trò đăng nhập `urovo_reader` và `urovo_writer` bằng công cụ quản trị PostgreSQL. Cấp quyền đọc như phần `GRANT SELECT` trong `init-dev.sql`, sau đó chạy `database/admin-grants.sql` với quyền chủ DB. Có thể đổi tên các vai trò trong lệnh cấp quyền theo cấu hình máy chủ.

`check_api.sql` kiểm tra từng sản phẩm có đúng một danh mục chính, ảnh đại diện nội bộ, nguồn và thông số. Phần cuối của `validate.sql` liệt kê mọi cặp sản phẩm và thuộc tính chưa có dữ liệu, kể cả thuộc tính không áp dụng, chẳng hạn khổ giấy của máy tính bảng.

Open [the offline gallery](../anh-urovo.html) locally. Keep it next to `public/`. On the web server, serve `public/uploads/urovo/` at `/uploads/urovo/`. Product links use `/products/{slug}`, and `products.official_url` retains the manufacturer's source link.

Run `local_images.sql` after the seed for a local image library. It links product images to `product_assets.storage_url` and accessory images to `product_accessories.storage_image_url`. Existing custom storage paths outside `/uploads/urovo/` are preserved. Covers have `asset_type = 'Ảnh đại diện'`. Gallery images for accessories without an existing relation are recorded as product assets with `asset_type = 'Phụ kiện'`. Other site artwork and the source pages are indexed in `urovo_images.json`. A single file can serve multiple products.

## Ảnh WebP

Trong `urovo_images.json`, trường `sha256` thuộc về tệp đang phục vụ trên website.
Trường `original_sha256` nhận diện ảnh trước khi nén. Khi chạy lại lệnh `publish`,
công cụ dùng mã này để lấy lại bản WebP tương ứng và giữ nguyên liên kết đã xuất bản.
Ảnh do quản trị viên tải lên trong thư mục `managed` được lưu riêng.

Với PostgreSQL tự quản lý đã có dữ liệu cũ, sao lưu rồi chạy
`psql -v ON_ERROR_STOP=1 -d urovo_catalog -f database/migrations/003_webp.sql`
sau khi tạo các bảng quản trị. Tệp SQL chỉ chuyển các đường dẫn cũ đã biết và khóa dịch
liên quan. Có thể chạy lại an toàn. Khi tạo cơ sở dữ liệu mới, `local_images.sql` đã chứa đường dẫn mới.

Để thử nén ảnh PNG và JPEG trong danh mục, chạy từ thư mục gốc dự án.

```powershell
dotnet run --project tools/OptimizeImages -c Release -- --sample
dotnet run --project tools/OptimizeImages -c Release
```

Kết quả thử nằm trong `tools/OptimizeImages/bin/candidates/`, ngoài phạm vi Git.
Lệnh thứ hai tạo `index.json` để so sánh kích thước và kiểm tra từng tệp trước khi sử dụng.
Công cụ giữ nguyên ảnh đang phục vụ. Khi thay ảnh, cần cập nhật cùng lúc đường dẫn,
mã tệp, khóa bản dịch, thư viện HTML và dữ liệu SQL.

## Dùng ảnh tiếng Việt

Mở [thư viện ảnh](../anh-urovo.html) cạnh thư mục `public`. Chọn **Chỉ ảnh có bản dịch** để lọc ảnh có lớp chữ. Bấm vào ảnh để đọc nội dung bên dưới hoặc chọn **Xem ảnh gốc** để đối chiếu. Ô tìm kiếm nhận tiếng Việt có dấu và không dấu.

[Dữ liệu dịch](../public/urovo-vi.json) dùng 12 ký tự đầu của SHA-256 ở cuối tên tệp làm khóa. Mỗi mục có `title` và có thể có `layers`. Mỗi vùng chữ gồm tọa độ trái, trên, chiều rộng, chiều cao tính theo phần trăm ảnh, nội dung tiếng Việt và màu nền tùy chọn (`sang`, `trang`, `dam`, `xanh`). Dùng `\n` trong nội dung để ngắt dòng. Ảnh dùng chung giữa nhiều sản phẩm chỉ cần khai báo một lần.

Sau khi sửa bản dịch, chạy lệnh sau từ thư mục dự án để cập nhật thư viện, thông tin `vi` trong `database/urovo_images.json` và `database/local_images.sql`. Lệnh này chỉ đọc dữ liệu cục bộ và giữ nguyên các tệp trong `public/uploads`.

```powershell
python -X utf8 tools/urovo_images.py localize --xlsx 'Dữ liệu nền Mobile Computers - hoàn thiện.xlsx'
```

Khi nạp lại `local_images.sql`, các bản ghi ảnh sản phẩm có đường dẫn trống hoặc thuộc `/uploads/urovo/` sẽ được cập nhật cả tên và loại ảnh. Tên loại mới gồm `Ảnh bìa` và `Ảnh danh mục`. Các trường gốc trong tệp JSON vẫn giữ nội dung từ nguồn để đối chiếu.

Để dùng lớp chữ trên trang sản phẩm khi máy chủ phục vụ thư mục `public` ở đường dẫn gốc, tải CSS, JavaScript và dữ liệu dịch một lần. Ví dụ sau dùng đường dẫn ảnh từ cơ sở dữ liệu và tên tiếng Việt của ảnh.

```html
<link rel="stylesheet" href="/urovo-vi.css">
<script src="/urovo-vi.js"></script>
<div id="anh-san-pham"></div>
<script type="module">
  const response = await fetch("/urovo-vi.json")
  if (!response.ok) throw new Error("Không tải được bản dịch ảnh")
  UrovoVI.setup(await response.json())
  const anh = UrovoVI.create(
    "/uploads/urovo/dt630/feature-dt630-xinpinxiangqingyesheji-dinggao-03-c395bd29bc55.webp",
    "DT630 · Máy ảnh 50 MP"
  )
  document.getElementById("anh-san-pham").replaceChildren(anh)
</script>
```

Khi tích hợp dữ liệu động, truyền `product_assets.storage_url` hoặc `product_accessories.storage_image_url` vào `UrovoVI.create`. Thêm lớp CSS `goc` vào phần tử trả về để ẩn bản dịch. Tệp ảnh mở trực tiếp vẫn chứa chữ gốc.

## Refresh the images

The collector uses Python with Pillow and the curl command. Run from the repository root in PowerShell. Use the same temporary directory to resume downloads, or a new one to refresh the site snapshot.

```powershell
$imageCache = Join-Path ([System.IO.Path]::GetTempPath()) ('urovo-images-' + [guid]::NewGuid().ToString('N'))
$workbook = 'Dữ liệu nền Mobile Computers - hoàn thiện.xlsx'
python -X utf8 tools/urovo_images.py crawl --cache $imageCache --xlsx $workbook
python -X utf8 tools/urovo_images.py download --cache $imageCache --xlsx $workbook
python -X utf8 tools/urovo_images.py publish --cache $imageCache --xlsx $workbook
```

The publish step generates files locally. It keeps originals, skips responsive size variants and deduplicates by file content. Review `failed` and `pages_failed` in the JSON file before reloading the SQL. The script leaves existing files in place.

## Refresh catalog data

Regenerate the seed after updating the workbook:

```bash
python tools/xlsx_to_postgres_seed.py \
  --xlsx "D:/path/to/Dữ liệu nền Mobile Computers - hoàn thiện.xlsx" \
  --supplement database/additional_specs.json \
  --output database/seed.sql
```

For a hosted deployment, run the same SQL files against the PostgreSQL connection string supplied by the hosting provider. Keep `schema.sql` as the structural migration and regenerate only `seed.sql` when the catalog data changes. `validate.sql` checks core relationships and prints missing specifications for review. If an older database was already created, run `database/migrations/001_separate_external_links.sql` once before loading the regenerated seed.
