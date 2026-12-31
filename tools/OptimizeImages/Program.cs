using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text.Json;
using SkiaSharp;

// Đọc danh mục từ thư mục gốc dự án. Chỉ ghi bản thử, không ghi đè ảnh gốc.
var root = Path.GetFullPath("public");
var output = Path.GetFullPath("tools/OptimizeImages/bin/candidates");
using var report = JsonDocument.Parse(File.ReadAllBytes("database/urovo_images.json"));
var images = report.RootElement.GetProperty("images").EnumerateArray()
    .Select(row => new Source(
        row.GetProperty("storage_url").GetString()!,
        row.GetProperty("sha256").GetString()!))
    .DistinctBy(source => source.Url)
    .Where(source => source.Url.EndsWith(".png") || source.Url.EndsWith(".jpg"))
    .OrderBy(source => source.Url, StringComparer.Ordinal)
    .ToArray();

var sample = args.Contains("--sample");
if (sample)
{
    // Chọn đều trên cả ảnh sản phẩm và hình minh họa của website.
    images = images.Where((_, index) => index % 43 == 0).ToArray();
}
Directory.CreateDirectory(output);
var candidates = new ConcurrentBag<Variant>();
var processed = 0;
long sourceBytes = 0;
var options = new ParallelOptions { MaxDegreeOfParallelism = 3 };

Parallel.ForEach(images, options, source =>
{
    var path = Path.GetFullPath(source.Url.TrimStart('/'), root);
    if (!source.Url.StartsWith("/uploads/urovo/", StringComparison.Ordinal) ||
        !path.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.Ordinal))
        throw new InvalidDataException(source.Url);

    var original = File.ReadAllBytes(path);
    if (Digest(original) != source.Digest)
        throw new InvalidDataException("Ảnh gốc đã thay đổi " + source.Url);

    Interlocked.Add(ref sourceBytes, original.Length);
    if (original.Length > 12_000 && Encode(source.Url, original) is { } version)
    {
        var destination = Path.Combine(output, source.Digest + ".webp");
        File.WriteAllBytes(destination, version.Data);
        candidates.Add(new Variant(source.Url, source.Digest, Digest(version.Data),
            original.Length, version.Data.Length, version.Width, version.Height));
    }
    var done = Interlocked.Increment(ref processed);
    if (done % 100 == 0 || done == images.Length)
        Console.WriteLine($"{done}/{images.Length}");
});

var variants = candidates.OrderBy(item => item.Url, StringComparer.Ordinal).ToArray();
var saved = variants.Sum(item => (long)item.Before - item.After);
var name = sample ? "sample.json" : "index.json";
File.WriteAllText(Path.Combine(output, name), JsonSerializer.Serialize(variants));
Console.WriteLine($"WebP {variants.Length}/{images.Length}, {sourceBytes:N0} -> {sourceBytes - saved:N0} bytes");

static string Digest(byte[] content) => Convert.ToHexStringLower(SHA256.HashData(content));

static Picture? Encode(string url, byte[] data)
{
    using var stream = new SKMemoryStream(data);
    using var codec = SKCodec.Create(stream) ?? throw new InvalidDataException(url);
    // Tránh làm mất khung hình hoặc xoay nhầm ảnh có hướng hiển thị riêng.
    if (codec.FrameCount > 1 || codec.EncodedOrigin != SKEncodedOrigin.TopLeft)
        return null;

    var name = Path.GetFileName(url);
    var maxEdge = name switch
    {
        _ when name.StartsWith("menu-") => 512,
        _ when name.StartsWith("accessory-") => 960,
        _ when name.StartsWith("cover-") => 1080,
        _ when name.StartsWith("feature-") => 1600,
        _ => 1920
    };
    var info = codec.Info;
    var scale = Math.Min(1d, (double)maxEdge / Math.Max(info.Width, info.Height));
    var width = Math.Max(1, (int)Math.Round(info.Width * scale));
    var height = Math.Max(1, (int)Math.Round(info.Height * scale));

    using var bitmap = SKBitmap.Decode(codec) ?? throw new InvalidDataException(url);
    var sampling = new SKSamplingOptions(SKCubicResampler.Mitchell);
    using var resized = scale < 1 ? bitmap.Resize(new SKSizeI(width, height), sampling) : null;
    if (scale < 1 && resized is null) throw new InvalidDataException(url);

    using var image = SKImage.FromBitmap(resized ?? bitmap);
    // Giữ thêm chi tiết trên màn hình thiết bị và các sơ đồ có chữ nhỏ.
    var quality = url.Contains("/site/") && !url.Contains("/software/") ? 86 : 90;
    using var encoded = image.Encode(SKEncodedImageFormat.Webp, quality);
    if (encoded is null || encoded.Size > data.Length * 0.9) return null;

    // Đọc lại từng tệp mới để loại ảnh lỗi trước khi tạo liên kết trong SQL.
    var bytes = encoded.ToArray();
    using var check = SKBitmap.Decode(bytes);
    if (check is null || check.Width != width || check.Height != height)
        throw new InvalidDataException(url);

    return new Picture(bytes, width, height);
}

record Source(string Url, string Digest);
record Picture(byte[] Data, int Width, int Height);
record Variant(string Url, string Original, string Digest, int Before, int After, int Width, int Height);
