using System.Collections.Concurrent;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Dapper;
using Npgsql;
using SkiaSharp;
using static Urovo.Api.Input;

namespace Urovo.Api;

public sealed record Translation(string Title, [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] JsonElement? Layers);

public sealed partial class MediaLibrary
{
    public const int MaxBytes = 8 * 1024 * 1024;
    private readonly string root;
    private readonly ConcurrentDictionary<string, string> urls = new();
    private readonly Dictionary<string, Translation> originals;
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    [GeneratedRegex(@"-([a-f0-9]{12})\.[a-zA-Z0-9]+\z")]
    private static partial Regex FileKey();

    public MediaLibrary(string publicRoot)
    {
        root = publicRoot;
        originals = JsonSerializer.Deserialize<Dictionary<string, Translation>>(
            File.ReadAllBytes(Path.Combine(root, "urovo-vi.json")), Json)!;
        foreach (var file in Directory.EnumerateFiles(Path.Combine(root, "uploads", "urovo"), "*", SearchOption.AllDirectories))
        {
            var match = FileKey().Match(file);
            if (match.Success)
                urls[match.Groups[1].Value] = "/" + Path.GetRelativePath(root, file).Replace('\\', '/');
        }
    }

    public string ValidateUrl(string? url)
    {
        var path = Required(url, 600);
        var match = FileKey().Match(path);
        Require(match.Success && urls.TryGetValue(match.Groups[1].Value, out var known) && known == path &&
            File.Exists(Path.Combine(root, path[1..])) && Path.GetExtension(path).ToLowerInvariant()
                is ".png" or ".jpg" or ".jpeg" or ".webp" or ".gif" or ".svg" or ".avif",
            "Chỉ dùng đường dẫn ảnh đã có trong thư viện nội bộ.");
        return path;
    }

    private async Task<Dictionary<string, Translation>> All(NpgsqlDataSource reader, CancellationToken ct)
    {
        var result = new Dictionary<string, Translation>(originals);
        foreach (var key in urls.Keys)
            result.TryAdd(key, new Translation("Ảnh UROVO", null));
        await using var conn = await reader.OpenConnectionAsync(ct);
        foreach (var (key, json) in await conn.QueryAsync<(string, string)>(
            "SELECT image_key, translation::text FROM image_translations"))
            if (urls.ContainsKey(key)) result[key] = JsonSerializer.Deserialize<Translation>(json, Json)!;
        return result;
    }

    public static void Map(WebApplication app, RouteGroupBuilder admin)
    {
        app.MapGet("/urovo-vi.json", async (HttpContext context, MediaLibrary files, NpgsqlDataSource reader, CancellationToken ct) =>
        {
            context.Response.Headers.CacheControl = "no-cache";
            return await files.All(reader, ct);
        }).WithSummary("Bản dịch hiện hành của thư viện ảnh");

        var media = admin.MapGroup("/media");
        media.MapGet("", async (string? q, int? page, int? pageSize, MediaLibrary files, NpgsqlDataSource reader, CancellationToken ct) =>
        {
            var index = page ?? 1;
            var size = pageSize ?? 30;
            Require(index is >= 1 and <= 1000000 && size is >= 1 and <= 100, "Phân trang không hợp lệ.");
            var term = Optional(q, 120) ?? "";
            var translations = await files.All(reader, ct);
            var matches = files.urls.Where(pair => pair.Value.Contains(term, StringComparison.OrdinalIgnoreCase)
                || translations.GetValueOrDefault(pair.Key)?.Title.Contains(term, StringComparison.OrdinalIgnoreCase) == true)
                .OrderBy(p => p.Value, StringComparer.Ordinal).ToArray();
            var items = matches.Skip((index - 1) * size).Take(size).Select(pair => new
                { key = pair.Key, url = pair.Value, title = translations.GetValueOrDefault(pair.Key)?.Title });
            return new { page = index, pageSize = size, total = matches.Length, items };
        });
        media.MapGet("/{key}", async (string key, MediaLibrary files, NpgsqlDataSource reader, CancellationToken ct) =>
        {
            Found(files.urls.TryGetValue(key, out var url));
            var all = await files.All(reader, ct);
            return new { key, url, translation = all[key] };
        });
        media.MapPost("", (HttpRequest request, MediaLibrary files, CancellationToken ct) =>
            files.Upload(request, ct)).Accepts<byte[]>("image/png", "image/jpeg", "image/webp", "multipart/form-data")
            .WithSummary("Tải lên ảnh PNG, JPEG hoặc WebP tối đa 8 MiB");
        media.MapPut("/{key}/translation", async (string key, Translation input, ClaimsPrincipal me,
            MediaLibrary files, ManagementDb db, CancellationToken ct) =>
        {
            Found(files.urls.ContainsKey(key));
            var title = Required(input.Title, 250);
            if (input.Layers is { } layers) CheckLayers(layers);
            var json = JsonSerializer.Serialize(new Translation(title, input.Layers), Json);
            await using var conn = await db.Open(ct);
            await conn.ExecuteAsync("""
                INSERT INTO image_translations(image_key,translation,updated_by) VALUES (@key,CAST(@json AS jsonb),@actor)
                ON CONFLICT (image_key) DO UPDATE SET translation=excluded.translation,
                    updated_by=excluded.updated_by,updated_at=now()
                """, new { key, json, actor = UserId(me) });
            return Results.NoContent();
        });
        media.MapDelete("/{key}/translation", async (string key, ManagementDb db, MediaLibrary files, CancellationToken ct) =>
        {
            Found(files.urls.ContainsKey(key));
            await using var conn = await db.Open(ct);
            await conn.ExecuteAsync("DELETE FROM image_translations WHERE image_key=@key", new { key });
            return Results.NoContent();
        }).WithSummary("Bỏ thay đổi để dùng lại bản dịch gốc");
    }

    private static void CheckLayers(JsonElement layers)
    {
        Require(layers.ValueKind == JsonValueKind.Array && layers.GetArrayLength() <= 60,
            "Một ảnh có tối đa 60 vùng chữ.");
        foreach (var layer in layers.EnumerateArray())
        {
            Require(layer.ValueKind == JsonValueKind.Array && layer.GetArrayLength() is 5 or 6,
                "Mỗi vùng gồm x, y, rộng, cao, nội dung và màu tùy chọn.");
            for (var i = 0; i < 4; i++)
                Require(layer[i].ValueKind == JsonValueKind.Number && layer[i].TryGetDouble(out var n) && n is >= 0 and <= 100,
                    "Tọa độ vùng chữ phải nằm trong khoảng 0–100%.");
            Require(layer[2].GetDouble() > 0 && layer[3].GetDouble() > 0 &&
                    layer[0].GetDouble() + layer[2].GetDouble() <= 100.001 &&
                    layer[1].GetDouble() + layer[3].GetDouble() <= 100.001, "Vùng chữ vượt ngoài ảnh.");
            Require(layer[4].ValueKind == JsonValueKind.String, "Thiếu nội dung vùng chữ.");
            Required(layer[4].GetString(), 800);
            if (layer.GetArrayLength() == 6)
                Require(layer[5].ValueKind == JsonValueKind.String && layer[5].GetString() is "sang" or "trang" or "dam" or "xanh",
                    "Màu nền không hợp lệ.");
        }
    }

    private async Task<IResult> Upload(HttpRequest request, CancellationToken ct)
    {
        using var buffer = new MemoryStream();
        var mime = request.ContentType?.Split(';')[0];
        if (request.HasFormContentType)
        {
            var form = await request.ReadFormAsync(ct);
            Require(form.Files.Count == 1, "Tải lên một ảnh mỗi lần.");
            var file = form.Files[0];
            mime = file.ContentType;
            await file.CopyToAsync(buffer, ct);
        }
        else await request.Body.CopyToAsync(buffer, ct);
        Require(buffer.Length is > 0 and <= MaxBytes, "Ảnh trống hoặc vượt quá 8 MiB.", 413);
        var data = buffer.ToArray();
        var ext = CheckImage(data, mime);
        var digest = SHA256.HashData(data);
        var key = Convert.ToHexStringLower(digest)[..12];
        var directory = Path.Combine(root, "uploads", "urovo", "managed");
        Directory.CreateDirectory(directory);
        var path = urls.GetValueOrDefault(key) ?? $"/uploads/urovo/managed/image-{key}.{ext}";
        var destination = Path.Combine(root, path[1..]);
        if (!File.Exists(destination))
        {
            var temp = Path.Combine(directory, Guid.NewGuid().ToString("N") + ".tmp");
            try
            {
                await File.WriteAllBytesAsync(temp, data, ct);
                try { File.Move(temp, destination); }
                catch (IOException) when (File.Exists(destination)) { }
            }
            finally { File.Delete(temp); }
        }
        using var saved = File.OpenRead(destination);
        Require(SHA256.HashData(saved).AsSpan().SequenceEqual(digest), "Mã ảnh bị trùng.", 409);
        urls[key] = path;
        return Results.Created("/api/admin/media/" + key, new { key, url = path });
    }

    private static string CheckImage(byte[] data, string? mime)
    {
        using var stream = new SKMemoryStream(data);
        using var codec = SKCodec.Create(stream);
        Require(codec != null, "Không đọc được ảnh.", 415);
        var extension = (codec.EncodedFormat, mime) switch
        {
            (SKEncodedImageFormat.Jpeg, "image/jpeg") => "jpg",
            (SKEncodedImageFormat.Png, "image/png") => "png",
            (SKEncodedImageFormat.Webp, "image/webp") => "webp",
            _ => throw new ApiError(415, "Nội dung phải khớp định dạng PNG, JPEG hoặc WebP.")
        };
        var info = codec.Info;
        Require(info.Width is > 0 and <= 8192 && info.Height is > 0 and <= 8192 &&
            (long)info.Width * info.Height <= 16000000 && codec.FrameCount <= 1,
            "Chỉ hỗ trợ ảnh tĩnh tối đa 16 triệu điểm ảnh và 8.192 điểm mỗi cạnh.");
        using var bitmap = new SKBitmap(new SKImageInfo(info.Width, info.Height, SKColorType.Rgba8888, SKAlphaType.Premul));
        Require(codec.GetPixels(bitmap.Info, bitmap.GetPixels()) == SKCodecResult.Success, "Dữ liệu ảnh bị hỏng.", 415);
        return extension;
    }
}

