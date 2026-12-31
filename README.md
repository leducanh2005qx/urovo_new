# Danh mục UROVO Việt Nam

Mở [trang chủ UROVO Việt Nam](http://127.0.0.1:5080/) để tìm thiết bị, so sánh thông số và gửi yêu cầu tư vấn hoặc báo giá. [Trang quản trị](http://127.0.0.1:5080/admin) dùng để quản lý sản phẩm, ảnh tiếng Việt, tài khoản và yêu cầu của khách hàng. Cả hai giao diện dùng React và TypeScript, kết nối với ASP.NET Core 10 và PostgreSQL 17. Thư viện `anh-urovo.html` vẫn mở độc lập.

## Chạy trên máy phát triển

Cần Docker Desktop đang chạy, .NET SDK 10, Python 3.10 trở lên và Node.js 22.12 trở lên có npm để tạo bản giao diện. Từ thư mục gốc dự án, chạy lệnh sau trong PowerShell.

```powershell
python -X utf8 tools/start_backend.py
```

Lần đầu, lệnh tạo mật khẩu ngẫu nhiên trong `.local/`, khởi động PostgreSQL, nạp dữ liệu, cài các gói npm và đóng gói cả hai giao diện. Các lần sau dùng lại ổ dữ liệu Docker và đóng gói lại khi mã giao diện thay đổi. PostgreSQL lắng nghe tại `127.0.0.1:55432`. API đọc danh mục qua `urovo_reader` và ghi dữ liệu qua `urovo_writer`. Đăng nhập bằng tên `admin` và mật khẩu ban đầu trong `.local/admin-password` nếu chưa đổi. Giữ tệp này riêng trên máy. Chọn **Đổi mật khẩu** ở cuối thanh điều hướng sau khi đăng nhập.

## Trang giới thiệu

- [Sản phẩm](http://127.0.0.1:5080/san-pham) lấy danh mục, thiết bị đang hiển thị và bộ lọc từ PostgreSQL. Có thể sao chép địa chỉ sau khi lọc để gửi đúng danh sách cho khách. Mở [DT630](http://127.0.0.1:5080/san-pham/dt630) để xem ảnh, phụ kiện và so sánh với mẫu khác.
- [Ngành nghề](http://127.0.0.1:5080/nganh-nghe) gợi ý thiết bị theo từng công việc. Khi một mẫu máy bị ẩn, trang chuyển sang gợi ý tư vấn. Chọn **Yêu cầu báo giá** từ trang sản phẩm để điền sẵn tên máy. Nhân viên nhận yêu cầu trong mục **Tư vấn & báo giá**.
- Mã giao diện nằm ở `frontend/site/`. Tệp `main.tsx` chọn trang theo địa chỉ, `catalog.ts` đọc API và `shared.tsx` hiển thị ảnh với lớp chữ tiếng Việt. Tệp ảnh gốc lưu trong `public/uploads/urovo/`.
- Nội dung giới thiệu công ty nằm trong `Company.tsx`, hình minh họa trong `art.ts`, nội dung ngành nghề và phần mềm trong `content.ts`, tin bài trong `articles.ts`. Sửa những tệp này rồi đóng gói lại để cập nhật nội dung. Các thay đổi sản phẩm trong quản trị có hiệu lực khi tải lại trang.

## Thư viện ảnh khi chuyển máy

Ảnh đã được tối ưu trong `public/uploads/urovo/`. Sau khi tải mã từ GitHub, chạy
`python -X utf8 tools/start_backend.py` như bình thường. Lệnh này tự cập nhật liên kết ảnh cũ
trên ổ PostgreSQL đã có bằng `database/migrations/003_webp.sql`. Nếu máy chủ đang chạy
khi thay bộ ảnh, dừng bằng Ctrl+C rồi khởi động lại để đọc đúng lớp chữ.

Để kiểm tra ảnh, mã tệp, lớp chữ và các đường dẫn nội bộ, chạy
`python -X utf8 tools/test_images.py`. Xem [cách quản lý bản WebP](database/README.md#ảnh-webp).

## Sử dụng trang quản trị

- **Tổng quan** hiển thị số sản phẩm, danh mục, ảnh và yêu cầu mới theo quyền. Chọn một thanh trong biểu đồ để lọc sản phẩm của danh mục tương ứng.
- **Sản phẩm** cho phép tạo, sửa, ẩn và khôi phục. Sau khi tạo, dùng hai thẻ **Ảnh sản phẩm** và **Phụ kiện** để bổ sung liên kết.
- **Thư viện ảnh** hỗ trợ tải ảnh mới, thêm vùng chữ tiếng Việt và xem trước. Khi lưu, bản dịch áp dụng cho mọi sản phẩm dùng chung tệp.
- **Tư vấn & báo giá** dành cho nhân viên kinh doanh và quản trị viên. **Tài khoản** chỉ hiện cho quản trị viên. Xem [quyền và API quản trị](backend/ADMIN.md).

## Phát triển và kiểm thử

Khi phát triển, chạy `npm.cmd --prefix frontend run dev` cùng backend và truy cập `http://127.0.0.1:5173/` hoặc `http://127.0.0.1:5173/admin/`. Vite chuyển tiếp API, ảnh và dữ liệu tiếng Việt sang cổng 5080. Để kiểm tra kiểu và đóng gói cả hai giao diện, dùng `npm.cmd --prefix frontend run build`.

Mở [trạng thái](http://127.0.0.1:5080/api/health), [danh sách sản phẩm](http://127.0.0.1:5080/api/products), [chi tiết DT630](http://127.0.0.1:5080/api/products/dt630) hoặc [tài liệu OpenAPI](http://127.0.0.1:5080/openapi/v1.json). Khi API đã chạy ở cổng 5080, dùng trực tiếp các địa chỉ trên. Chạy kiểm thử trong cửa sổ khác.

```powershell
python -X utf8 tools/test_backend.py
```

Bộ thử trên đối chiếu danh mục ban đầu với Excel và dữ liệu bổ sung. Sau khi biên tập danh mục, nội dung được sửa có thể khác bản nguồn. Để kiểm tra các thao tác quản trị, dùng các lệnh sau. Bộ thử tự tạo DB và thư mục ảnh tạm rồi thu hồi chúng sau khi chạy.

```powershell
dotnet build backend/Urovo.Api.csproj -c Release
python -X utf8 tools/test_admin.py
```

Để chỉ khởi động và kiểm tra DB, dùng `python -X utf8 tools/start_backend.py --db-only`. Để dừng một lần chạy trong cửa sổ lệnh, nhấn Ctrl+C rồi dùng `docker compose stop db` khi muốn dừng cả PostgreSQL. Dữ liệu vẫn nằm trên ổ Docker.

## API đọc dữ liệu

| Yêu cầu GET | Kết quả |
| --- | --- |
| `/api/health` | Số sản phẩm, danh mục, mẫu có thông số và ảnh đại diện. HTTP 503 khi thiếu dữ liệu bắt buộc hoặc không truy vấn được DB. |
| `/api/categories` | Tên, mã đường dẫn và số sản phẩm. K388 Pro thuộc cả nhóm RFID và máy in. |
| `/api/showcase` | Danh mục, thẻ sản phẩm công khai, ảnh dùng trong trình đơn và thuộc tính dùng để lọc trên trang giới thiệu. |
| `/api/products?q=may%20tinh&category=may-tinh-di-dong&page=1&pageSize=12` | Tìm theo tên máy, mã, mô tả, kiểu máy hoặc danh mục. Hỗ trợ tiếng Việt không dấu. Mỗi trang mặc định 12 sản phẩm, tối đa 100. |
| `/api/filters?category=may-in` | Thông số được phép lọc và số sản phẩm ứng với từng giá trị. Có thể bỏ tham số danh mục. |
| `/api/products?spec=wifi&value=Wi-Fi%207` | Lọc theo một cặp mã và giá trị chính xác lấy từ `/api/filters`. Có thể kết hợp từ khóa và danh mục. |
| `/api/products/{slug}` | Chi tiết một sản phẩm gồm `cover`, `categories`, `specifications`, `images` và `accessories`. |

Khách có thể gửi `POST /api/requests`. Chỉ nhân viên có quyền mới xem và xử lý được yêu cầu. [Hướng dẫn quản trị](backend/ADMIN.md) có ví dụ đăng nhập, cập nhật sản phẩm và nhận báo giá.

Danh sách trả về `items`, `page`, `pageSize`, `total` và `totalPages`. Dùng `slug` để mở chi tiết trong website. Đối với thông số có nhiều phiên bản, hiển thị `value` kèm `unit` nếu có. `numericValue` chỉ có số khi giá trị đơn nghĩa.

Ảnh trong `cover.url`, `images[].url` và `accessories[].imageUrl` dùng đường dẫn nội bộ `/uploads/urovo/...`. Ảnh phụ kiện chưa có quan hệ được xác nhận nằm trong `images` với loại `Phụ kiện`. Các quan hệ `included`, `optional` và `unknown` tương ứng với kèm máy, tùy chọn và chưa xác định. [Cách ghép lớp chữ tiếng Việt](database/README.md#dùng-ảnh-tiếng-việt) dùng chính các đường dẫn này.

## Cập nhật dữ liệu

Excel ban đầu có 228 ô thông số cho 12 mẫu. [Dữ liệu bổ sung](database/additional_specs.json) ghi 436 giá trị cho 29 mẫu còn lại, kèm URL nguồn của từng mẫu. Bộ nhập ưu tiên ô Excel có dữ liệu. Tên cột có thể kèm đơn vị, ví dụ `RAM (GB)`. Để thêm loại thông số, khai báo mã, tên, nhóm và cờ lọc trong bảng `ThuocTinh` hoặc `fields` của tệp bổ sung.

Sau khi chỉnh dữ liệu, tạo lại SQL rồi cập nhật DB đang dùng. Thao tác `--reload` ghi lại các bản ghi trùng khóa từ bản nguồn và có thể thay thế nội dung đã sửa qua API. Hãy sao lưu dữ liệu trước khi nhập lại trên DB có chỉnh sửa. Khởi động thông thường không cần `--reload`. Xem [hướng dẫn dữ liệu và ảnh](database/README.md) khi có ảnh mới.

```powershell
python -X utf8 tools/xlsx_to_postgres_seed.py --xlsx 'Dữ liệu nền Mobile Computers - hoàn thiện.xlsx' --supplement database/additional_specs.json --output database/seed.sql
python -X utf8 tools/start_backend.py --db-only --reload
```

## Cấu hình khi đưa lên máy chủ

Chạy lần lượt `npm ci --prefix frontend`, `npm --prefix frontend run build` và `dotnet publish backend/Urovo.Api.csproj -c Release`. Bản phát hành kèm giao diện trong `AdminUI/`. Đưa thư mục `backend/bin/Release/net10.0/publish/` và thư mục `public/` lên máy chủ. Chạy `dotnet Urovo.Api.dll` từ thư mục phát hành trên máy có ASP.NET Core Runtime 10.

Nạp SQL theo [thứ tự khởi tạo](database/README.md#create-and-load-locally) trên PostgreSQL có hỗ trợ `unaccent`. Cấu hình biến môi trường bằng công cụ quản lý bí mật của máy chủ.

| Biến | Nội dung |
| --- | --- |
| `ConnectionStrings__Catalog` | Chuỗi kết nối Npgsql của tài khoản chỉ đọc các bảng danh mục. |
| `ConnectionStrings__Management` | Chuỗi kết nối của tài khoản ghi với quyền theo `database/admin-grants.sql`. |
| `Urovo__AdminPassword` | Mật khẩu quản trị ban đầu, chỉ cần khi bảng tài khoản đang trống. Bỏ biến này sau khi khởi tạo. |
| `Urovo__PublicRoot` | Đường dẫn tuyệt đối đến thư mục `public`. Dùng ổ lưu trữ lâu dài, cho phép ứng dụng ghi vào `uploads/urovo/managed`. |
| `ASPNETCORE_URLS` | Địa chỉ lắng nghe của ứng dụng, mặc định `http://127.0.0.1:5080`. |

Khi gắn tên miền, dùng HTTPS và chuyển tiếp `/api/`, `/uploads/urovo/` và `/urovo-vi.*` tới API cùng tên miền. Đường dẫn `/urovo-vi.json` được ghép từ tệp gốc và bản sửa trong DB nên cần chuyển tiếp đến ứng dụng. Nếu dùng proxy, cấu hình địa chỉ proxy tin cậy để giới hạn tần suất theo IP khách.
