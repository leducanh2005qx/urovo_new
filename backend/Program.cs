using Microsoft.Extensions.FileProviders;
using Npgsql;
using Urovo.Api;

var builder = WebApplication.CreateBuilder(args);
var root = builder.Environment.ContentRootPath;
var publicDir = Path.GetFullPath(builder.Configuration["Urovo:PublicRoot"] ?? "../public", root);
var connection = builder.Configuration.GetConnectionString("Catalog");
if (string.IsNullOrWhiteSpace(connection))
{
    var keyFile = Path.GetFullPath("../.local/pg-reader", root);
    if (!File.Exists(keyFile))
        throw new InvalidOperationException("Chạy tools/start_backend.py hoặc cấu hình ConnectionStrings__Catalog.");
    connection = new NpgsqlConnectionStringBuilder
    {
        Host = "127.0.0.1", Port = 55432, Database = "urovo_catalog",
        Username = "urovo_reader", Password = File.ReadAllText(keyFile).Trim(),
        Timeout = 5, CommandTimeout = 15
    }.ConnectionString;
}

if (string.IsNullOrWhiteSpace(builder.Configuration["urls"]))
    builder.WebHost.UseUrls("http://127.0.0.1:5080");
builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(connection));
builder.Services.AddSingleton<Catalog>();
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();

var app = builder.Build();
app.UseExceptionHandler(handler => handler.Run(context =>
{
    var error = context.Features.Get<Microsoft.AspNetCore.Diagnostics.IExceptionHandlerFeature>()?.Error;
    return error is NpgsqlException or TimeoutException
        ? Results.Problem(statusCode: 503, title: "Tạm thời không truy vấn được danh mục.").ExecuteAsync(context)
        : Results.Problem(statusCode: 500, title: "Không xử lý được yêu cầu.").ExecuteAsync(context);
}));
app.UseStatusCodePages(context =>
{
    var code = context.HttpContext.Response.StatusCode;
    return Results.Problem(statusCode: code, title: code switch
    {
        400 => "Tham số không hợp lệ.",
        404 => "Không tìm thấy tài nguyên.",
        405 => "Phương thức không được hỗ trợ.",
        _ => "Không xử lý được yêu cầu."
    }).ExecuteAsync(context.HttpContext);
});

// Chỉ phục vụ thư mục ảnh và ba tệp ghép lớp tiếng Việt.
using var files = new PhysicalFileProvider(publicDir);
app.UseWhen(ctx => ctx.Request.Path.StartsWithSegments("/uploads/urovo") ||
    ctx.Request.Path.Value is "/urovo-vi.js" or "/urovo-vi.css" or "/urovo-vi.json",
    branch => branch.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = files,
        OnPrepareResponse = ctx =>
        {
            ctx.Context.Response.Headers.XContentTypeOptions = "nosniff";
            if (ctx.Context.Request.Path.StartsWithSegments("/uploads/urovo"))
                ctx.Context.Response.Headers.CacheControl = "public,max-age=86400";
        }
    }));

app.MapOpenApi();
app.MapGet("/", () => new
{
    name = "Danh mục UROVO Việt Nam",
    health = "/api/health", categories = "/api/categories", products = "/api/products",
    filters = "/api/filters", openApi = "/openapi/v1.json", translations = "/urovo-vi.json"
}).ExcludeFromDescription();

var api = app.MapGroup("/api");
api.MapGet("/health", async (Catalog db, CancellationToken ct) =>
{
    var health = await db.Health(ct);
    return Results.Json(health, statusCode: health.Status == "ok" ? 200 : 503);
}).Produces<CatalogHealth>().Produces<CatalogHealth>(503).WithSummary("Kiểm tra kết nối và độ phủ dữ liệu");

api.MapGet("/categories", (Catalog db, CancellationToken ct) => db.Categories(ct))
    .WithSummary("Danh mục và số sản phẩm, tính cả danh mục phụ");

api.MapGet("/filters", (string? category, Catalog db, CancellationToken ct) =>
    db.Filters(category?.Trim() ?? "", ct)).WithSummary("Các giá trị có thể lọc trong danh mục");

api.MapGet("/products", async ([AsParameters] ProductQuery query, Catalog db, CancellationToken ct) =>
{
    if (query.Validate() is { } error)
        return Results.Problem(statusCode: 400, title: error);
    return Results.Ok(await db.Products(query, ct));
}).Produces<ProductPage>().ProducesProblem(400).WithSummary("Tìm sản phẩm theo từ khóa, danh mục và thông số");

api.MapGet("/products/{slug}", async (string slug, Catalog db, CancellationToken ct) =>
    await db.Details(slug, ct) is { } product
        ? Results.Ok(product)
        : Results.Problem(statusCode: 404, title: "Không tìm thấy sản phẩm."))
    .Produces<ProductDetails>().ProducesProblem(404).WithSummary("Thông số, ảnh và phụ kiện của sản phẩm");

app.Run();

