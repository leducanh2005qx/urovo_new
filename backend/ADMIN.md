# Sử dụng trang và API quản trị UROVO

Mở [trang quản trị](http://127.0.0.1:5080/admin) và đăng nhập bằng tài khoản được cấp. Tài khoản đầu tiên trên máy phát triển là `admin`. Mật khẩu khởi tạo nằm trong `.local/admin-password` ở thư mục gốc dự án. Chọn **Đổi mật khẩu** để đặt lại. Những ví dụ PowerShell bên dưới dành cho việc gọi API trực tiếp.

Khởi động bằng `python -X utf8 tools/start_backend.py` từ thư mục gốc. Dùng [OpenAPI](http://127.0.0.1:5080/openapi/v1.json) để xem cấu trúc yêu cầu. Các ví dụ PowerShell dưới đây chạy trên máy phát triển.

## Đăng nhập và phân quyền

Đoạn lệnh sau đăng nhập bằng mật khẩu khởi tạo, xác nhận tài khoản và xem danh sách sản phẩm. Mật khẩu và mã phiên chỉ được dùng trong biến của phiên PowerShell.

```powershell
$base = 'http://127.0.0.1:5080/api/admin'
$body = @{
    username = 'admin'
    password = (Get-Content -LiteralPath .local/admin-password -Raw).Trim()
} | ConvertTo-Json
$auth = Invoke-RestMethod -Method Post -Uri "$base/login" -ContentType 'application/json' -Body $body
$headers = @{Authorization = 'Bearer ' + $auth.accessToken}
Invoke-RestMethod -Uri "$base/me" -Headers $headers
Invoke-RestMethod -Uri "$base/products" -Headers $headers
```

Đổi mật khẩu sau lần đầu đăng nhập. Ví dụ sau dùng hộp nhập ẩn của PowerShell, sau đó đăng nhập lại với mật khẩu mới. Những lần sau có thể dùng `Get-Credential` thay cho việc đọc tệp mật khẩu ban đầu.

```powershell
$new = Get-Credential -UserName admin -Message 'Nhập mật khẩu mới từ 12 đến 128 ký tự'
$change = @{
    currentPassword = (Get-Content -LiteralPath .local/admin-password -Raw).Trim()
    newPassword = $new.GetNetworkCredential().Password
} | ConvertTo-Json
Invoke-RestMethod -Method Put -Uri "$base/password" -Headers $headers -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($change))
$body = @{username = 'admin'; password = $new.GetNetworkCredential().Password} | ConvertTo-Json
$auth = Invoke-RestMethod -Method Post -Uri "$base/login" -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($body))
$headers = @{Authorization = 'Bearer ' + $auth.accessToken}
Remove-Variable -Name change, body, new
```

Mỗi phiên có hiệu lực 8 giờ. Dùng `Authorization: Bearer <accessToken>` cho các API có quyền. Đổi mật khẩu, thay đổi quyền hoặc khóa tài khoản sẽ thu hồi mọi phiên của tài khoản đó. Đăng xuất bằng `Invoke-RestMethod -Method Post -Uri "$base/logout" -Headers $headers` khi đã làm xong. Tệp mật khẩu khởi tạo không thay đổi mật khẩu trong DB ở lần khởi động tiếp theo.

| Vai trò | Phạm vi |
| --- | --- |
| `admin` | Quản lý tài khoản, nội dung và yêu cầu khách hàng |
| `editor` | Sản phẩm, danh mục, thông số, phụ kiện, ảnh và bản dịch |
| `sales` | Xem và xử lý yêu cầu tư vấn, báo giá |

Tất cả đường dẫn quản trị trong các bảng bên dưới có tiền tố `/api/admin`. Các thao tác tạo mới trả HTTP 201 và cập nhật thành công trả HTTP 204. Khi gặp HTTP 400 hãy kiểm tra dữ liệu, 401 cần đăng nhập, 403 thiếu quyền, 404 thiếu bản ghi, 409 có xung đột và 429 cần chờ trước khi thử lại.

| Phương thức và đường dẫn | Nội dung |
| --- | --- |
| `GET /users` | Danh sách tài khoản, vai trò và trạng thái |
| `POST /users` | Gửi `username`, `password` và `role` |
| `PUT /users/{id}` | Gửi `role`, `enabled` và `newPassword` nếu muốn đặt lại mật khẩu. Quản trị viên không thể tự khóa hay đổi quyền của mình. |
| `GET /me`, `PUT /password`, `POST /logout` | Mỗi nhân viên quản lý phiên và mật khẩu của mình |

## Biên tập danh mục

Mã đường dẫn và mã thuộc tính gồm chữ thường không dấu, chữ số, dấu gạch dưới hoặc gạch ngang. Giữ nguyên mã khi cập nhật. Hệ thống chặn xóa danh mục còn sản phẩm hoặc danh mục con, cũng như thông số và phụ kiện đang được sử dụng.

| Nhóm | Phương thức | Dữ liệu |
| --- | --- | --- |
| `/categories` | GET, POST, PUT hoặc DELETE theo `/{slug}` | `slug`, `name`, `parentSlug` tùy chọn |
| `/specs` | GET, POST, PUT hoặc DELETE theo `/{code}` | `code`, `name`, `unit`, `group`, `valueType`, `filterable`, `sortOrder` |
| `/accessories` | GET, POST, PUT hoặc DELETE theo `/{slug}` | `slug`, `name` |
| `/products` | GET, POST | Danh sách gồm cả sản phẩm đã ẩn. POST dùng cấu trúc sản phẩm bên dưới. |
| `/products/{slug}` | GET, PUT, DELETE | Đọc, cập nhật đầy đủ hoặc ẩn sản phẩm |
| `/products/{slug}/restore` | POST | Hiện lại sản phẩm |
| `/products/{slug}/images` | GET, POST, PUT hoặc DELETE theo `/{id}` | `url`, `title`, `type`, `sortOrder`. Loại ảnh có thể là Ảnh bìa, Ảnh danh mục, Tính năng, Ứng dụng hoặc Phụ kiện. |
| `/products/{slug}/accessories` | GET, PUT hoặc DELETE theo `/{mã-phụ-kiện}` | PUT gắn phụ kiện với `relation` là `included`, `optional` hoặc `unknown`, cùng `imageUrl` và `sortOrder` |

Dùng GET trước khi sửa sản phẩm. PUT thay thế toàn bộ danh mục và thông số trong một giao dịch. Giá trị của từng thông số là chuỗi. Các kiểu hỗ trợ là `text`, `numeric`, `boolean` và `json`. Giá trị số đơn dùng dấu chấm hoặc dấu phẩy thập phân. Trường nhiều cấu hình có sẵn được giữ nguyên khi giá trị không đổi.

```json
{
  "slug": "may-mau",
  "model": "Máy mẫu",
  "description": "Mô tả ngắn bằng tiếng Việt",
  "primaryCategory": "may-tinh-di-dong",
  "additionalCategories": [],
  "specifications": { "os": "Android 13", "ram_gb": "4" },
  "coverUrl": "/uploads/urovo/dt630/cover-dt630-product-filter-1adad30b8b34.webp",
  "coverTitle": "Ảnh đại diện"
}
```

Thay `coverUrl` bằng trường `url` của ảnh đã chọn trong thư viện. Khi xóa liên kết ảnh hoặc phụ kiện, tệp gốc vẫn được giữ để các sản phẩm khác có thể dùng tiếp.

## Ảnh và lớp chữ tiếng Việt

Tìm theo tên ảnh hoặc đường dẫn với `GET /media?q=dt630&page=1&pageSize=20`. Dùng `GET /media/{key}` để đọc chi tiết. Ảnh mới nhận PNG, JPEG hoặc WebP tĩnh, tối đa 8 MiB và 16 triệu điểm ảnh. Gửi trực tiếp nội dung tệp hoặc biểu mẫu `multipart/form-data` chứa một tệp. Ví dụ dưới đây dùng một ảnh có sẵn để thử nhận diện ảnh trùng.

```powershell
$file = 'public/uploads/urovo/dt630/cover-dt630-product-filter-1adad30b8b34.webp'
$image = Invoke-RestMethod -Method Post -Uri "$base/media" -Headers $headers -InFile $file -ContentType 'image/webp'
Invoke-RestMethod -Uri "$base/media/$($image.key)" -Headers $headers
```

Dùng `PUT /media/{key}/translation` để lưu lớp chữ. Mỗi vùng lần lượt gồm vị trí trái, trên, rộng, cao theo phần trăm, nội dung và màu tùy chọn. Hỗ trợ màu `sang`, `trang`, `dam`, `xanh`.

```json
{
  "title": "Màn hình hiển thị",
  "layers": [[10, 12, 40, 8, "Màn hình cảm ứng", "trang"]]
}
```

Thay đổi có hiệu lực trên mọi sản phẩm dùng chung ảnh sau khi tải lại `/urovo-vi.json` qua API. Dùng `DELETE /media/{key}/translation` để khôi phục bản gốc. Tệp ảnh và thư viện HTML ngoại tuyến vẫn giữ nguyên.

## Tư vấn và báo giá

Khách gửi `POST /api/requests` với ít nhất một trong hai trường `phone` và `email`. Dùng `kind` bằng `consultation` để tư vấn hoặc `quote` để báo giá. Yêu cầu báo giá cần sản phẩm đang hiển thị. Nếu bỏ số lượng, hệ thống lấy 1.

```json
{
  "kind": "quote",
  "productSlug": "dt630",
  "quantity": 5,
  "customerName": "Khách hàng mẫu",
  "email": "customer@example.com",
  "message": "Vui lòng báo giá kèm đế sạc."
}
```

Khách nhận mã và trạng thái tiếp nhận. Nhân viên dùng `GET /api/admin/requests?kind=quote&status=new&page=1&pageSize=20`, `GET /api/admin/requests/{id}` và `PUT /api/admin/requests/{id}` để xử lý. PUT ghi trạng thái và ghi chú nội bộ. Trạng thái gồm `new`, `in_progress`, `completed`, `cancelled`.

```json
{ "status": "in_progress", "staffNote": "Đang kiểm tra tồn kho." }
```

Thông tin khách hàng được lưu trong PostgreSQL. Hệ thống chưa gửi thư hoặc báo giá tự động. Tần suất mặc định cho mỗi địa chỉ IP là 6 yêu cầu khách hàng và 12 lần đăng nhập hoặc đổi mật khẩu mỗi phút.

