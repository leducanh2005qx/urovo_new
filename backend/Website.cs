using Microsoft.Extensions.FileProviders;

namespace Urovo.Api;

public static class Website
{
    public static void UseWebsite(this WebApplication app, string root)
    {
        var directory = Path.GetFullPath("../frontend/dist", root);
        if (!File.Exists(Path.Combine(directory, "index.html")))
            directory = Path.Combine(AppContext.BaseDirectory, "Website");

        // Cho phép chạy riêng API trong kiểm thử, kể cả khi chưa đóng gói React.
        if (!File.Exists(Path.Combine(directory, "index.html")))
            return;

        var files = new PhysicalFileProvider(directory);
        app.Lifetime.ApplicationStopped.Register(files.Dispose);
        app.UseStaticFiles(new StaticFileOptions { FileProvider = files });

        // Trình duyệt có thể quay về trang chủ từ một địa chỉ cũ. Giữ mã 404 và
        // để bộ xử lý lỗi mặc định trả JSON cho API, tài liệu và các tệp bị thiếu.
        app.Use(async (context, next) =>
        {
            await next(context);
            var request = context.Request;
            var response = context.Response;
            if (response.StatusCode != 404 || response.HasStarted || context.GetEndpoint() != null ||
                !HttpMethods.IsGet(request.Method) || !request.Headers.Accept.ToString().Contains("text/html") ||
                Path.HasExtension(request.Path.Value) || request.Path.StartsWithSegments("/api") ||
                request.Path.StartsWithSegments("/openapi") || request.Path.StartsWithSegments("/uploads") ||
                request.Path.StartsWithSegments("/assets") || request.Path.StartsWithSegments("/admin"))
                return;

            response.ContentType = "text/html; charset=utf-8";
            response.Headers.CacheControl = "no-cache";
            await response.SendFileAsync(Path.Combine(directory, "index.html"), context.RequestAborted);
        });

        void Page(string path, string file)
        {
            app.MapGet(path, (HttpResponse response) =>
            {
                response.Headers.CacheControl = "no-cache";
                return Results.File(Path.Combine(directory, file), "text/html; charset=utf-8");
            }).ExcludeFromDescription();
        }

        // Chỉ cấp HTML cho đường dẫn giao diện. URL API và ảnh bị thiếu vẫn trả 404.
        Page("/admin", "admin/index.html");
        foreach (var route in new[]
        {
            "/", "/san-pham", "/san-pham/{slug}", "/danh-muc/{slug}", "/tim-kiem",
            "/nganh-nghe", "/nganh-nghe/{slug}", "/phan-mem", "/phan-mem/tri-tue-nhan-tao",
            "/gioi-thieu", "/doi-tac", "/lien-he", "/ho-tro", "/phat-trien-ben-vung",
            "/tai-nguyen", "/bai-viet/{slug}", "/chinh-sach", "/dieu-khoan"
        })
            Page(route, "index.html");
    }
}
