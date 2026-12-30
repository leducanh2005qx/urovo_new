# Danh mục UROVO Việt Nam

API ASP.NET Core 10 đọc dữ liệu từ PostgreSQL 17 qua Npgsql. Ảnh và lớp chữ tiếng Việt được phục vụ cùng địa chỉ với API. Thư viện `anh-urovo.html` vẫn mở độc lập.

## Chạy trên máy phát triển

Cần Docker Desktop đang chạy, .NET SDK 10 và Python 3.10 trở lên. Từ thư mục gốc dự án, chạy lệnh sau trong PowerShell.

```powershell
python -X utf8 tools/start_backend.py
```

Lần đầu, lệnh tạo hai mật khẩu ngẫu nhiên trong `.local/`, khởi động PostgreSQL và nạp dữ liệu. Các lần sau dùng lại ổ dữ liệu Docker. Giữ các tệp mật khẩu cùng môi trường này và tránh đưa chúng lên Git. PostgreSQL chỉ lắng nghe trên `127.0.0.1:55432`. API dùng tài khoản `urovo_reader` có quyền đọc.

Mở [trạng thái](http://127.0.0.1:5080/api/health), [danh sách sản phẩm](http://127.0.0.1:5080/api/products), [chi tiết DT630](http://127.0.0.1:5080/api/products/dt630) hoặc [tài liệu OpenAPI](http://127.0.0.1:5080/openapi/v1.json). Khi API đã chạy ở cổng 5080, dùng trực tiếp các địa chỉ trên. Chạy kiểm thử trong cửa sổ khác.

```powershell
python -X utf8 tools/test_backend.py
```

Để chỉ khởi động và kiểm tra DB, dùng `python -X utf8 tools/start_backend.py --db-only`. Để dừng một lần chạy trong cửa sổ lệnh, nhấn Ctrl+C rồi dùng `docker compose stop db` khi muốn dừng cả PostgreSQL. Dữ liệu vẫn nằm trên ổ Docker.

## API đọc dữ liệu

| Yêu cầu GET | Kết quả |
| --- | --- |
| `/api/health` | Số sản phẩm, danh mục, mẫu có thông số và ảnh đại diện. HTTP 503 khi thiếu dữ liệu bắt buộc hoặc không truy vấn được DB. |
| `/api/categories` | Tên, mã đường dẫn và số sản phẩm. K388 Pro thuộc cả nhóm RFID và máy in. |
| `/api/products?q=may%20tinh&category=may-tinh-di-dong&page=1&pageSize=12` | Tìm theo tên máy, mã, mô tả, kiểu máy hoặc danh mục. Hỗ trợ tiếng Việt không dấu. Mỗi trang mặc định 12 sản phẩm, tối đa 100. |
| `/api/filters?category=may-in` | Thông số được phép lọc và số sản phẩm ứng với từng giá trị. Có thể bỏ tham số danh mục. |
| `/api/products?spec=wifi&value=Wi-Fi%207` | Lọc theo một cặp mã và giá trị chính xác lấy từ `/api/filters`. Có thể kết hợp từ khóa và danh mục. |
| `/api/products/{slug}` | Chi tiết một sản phẩm gồm `cover`, `categories`, `specifications`, `images` và `accessories`. |

Danh sách trả về `items`, `page`, `pageSize`, `total` và `totalPages`. Dùng `slug` để mở chi tiết trong website. Đối với thông số có nhiều phiên bản, hiển thị `value` kèm `unit` nếu có. `numericValue` chỉ có số khi giá trị đơn nghĩa.

Ảnh trong `cover.url`, `images[].url` và `accessories[].imageUrl` dùng đường dẫn nội bộ `/uploads/urovo/...`. Ảnh phụ kiện chưa có quan hệ được xác nhận nằm trong `images` với loại `Phụ kiện`. Các quan hệ `included`, `optional` và `unknown` tương ứng với kèm máy, tùy chọn và chưa xác định. [Cách ghép lớp chữ tiếng Việt](database/README.md#dùng-ảnh-tiếng-việt) dùng chính các đường dẫn này.

## Cập nhật dữ liệu

Excel ban đầu có 228 ô thông số cho 12 mẫu. [Dữ liệu bổ sung](database/additional_specs.json) ghi 436 giá trị cho 29 mẫu còn lại, kèm URL nguồn của từng mẫu. Bộ nhập ưu tiên ô Excel có dữ liệu. Tên cột có thể kèm đơn vị, ví dụ `RAM (GB)`. Để thêm loại thông số, khai báo mã, tên, nhóm và cờ lọc trong bảng `ThuocTinh` hoặc `fields` của tệp bổ sung.

Sau khi chỉnh dữ liệu, tạo lại SQL rồi cập nhật DB đang dùng. Thao tác này cập nhật các bản ghi trùng khóa, giữ lại bản ghi khác. Xem [hướng dẫn dữ liệu và ảnh](database/README.md) khi có ảnh mới.

```powershell
python -X utf8 tools/xlsx_to_postgres_seed.py --xlsx 'Dữ liệu nền Mobile Computers - hoàn thiện.xlsx' --supplement database/additional_specs.json --output database/seed.sql
python -X utf8 tools/start_backend.py --db-only --reload
```

## Cấu hình khi đưa lên máy chủ

Tạo bản phát hành bằng `dotnet publish backend/Urovo.Api.csproj -c Release`. Đưa thư mục `backend/bin/Release/net10.0/publish/` và thư mục `public/` lên máy chủ. Chạy `dotnet Urovo.Api.dll` từ thư mục phát hành trên máy có ASP.NET Core Runtime 10.

Nạp SQL theo [thứ tự khởi tạo](database/README.md#create-and-load-locally) trên PostgreSQL có hỗ trợ `unaccent`. Cấu hình biến môi trường bằng công cụ quản lý bí mật của máy chủ.

| Biến | Nội dung |
| --- | --- |
| `ConnectionStrings__Catalog` | Chuỗi kết nối Npgsql của tài khoản chỉ đọc các bảng danh mục. |
| `Urovo__PublicRoot` | Đường dẫn tuyệt đối đến thư mục `public` chứa ảnh và ba tệp `urovo-vi.*`. |
| `ASPNETCORE_URLS` | Địa chỉ lắng nghe của ứng dụng, mặc định `http://127.0.0.1:5080`. |

Khi gắn tên miền, chuyển tiếp `/api/`, `/uploads/urovo/` và `/urovo-vi.*` từ máy chủ web tới API cùng tên miền. API hiện chỉ phục vụ danh mục công khai. Các thao tác quản trị, đăng nhập và đơn hàng nằm ngoài phạm vi bản này.
