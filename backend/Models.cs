using Microsoft.AspNetCore.Mvc;

namespace Urovo.Api;

public sealed record CatalogHealth(string Status, int Products, int Categories, int ProductsWithSpecs, int Covers);
public sealed record Category(string Slug, string Name, string? ParentSlug, int ProductCount);
public sealed record CategoryLink(string Slug, string Name, bool IsPrimary);
public sealed record ImageRef(string Url, string Title, string Type);
public sealed record Accessory(string Slug, string Name, string Relation, string? ImageUrl);
public sealed record Specification(string Code, string Name, string? Group, string? Unit, string Value, decimal? NumericValue);
public sealed record FilterOption(string Value, int ProductCount);
public sealed record SpecFilter(string Code, string Name, string? Unit, List<FilterOption> Options);

public record ProductCard(string Slug, string Model, string? DeviceType, string? Label,
    string? Description, string PrimaryCategory, ImageRef? Cover);

public sealed record ProductDetails : ProductCard
{
    public ProductDetails(ProductCard card) : base(card) { }

    public List<CategoryLink> Categories { get; } = [];
    public List<Specification> Specifications { get; } = [];
    public List<ImageRef> Images { get; } = [];
    public List<Accessory> Accessories { get; } = [];
}

public sealed record ProductPage(int Page, int PageSize, int Total, int TotalPages, List<ProductCard> Items);

public sealed class ProductQuery
{
    [FromQuery(Name = "q")] public string? Q { get; init; }
    [FromQuery(Name = "category")] public string? Category { get; init; }
    [FromQuery(Name = "spec")] public string? Spec { get; init; }
    [FromQuery(Name = "value")] public string? Value { get; init; }
    [FromQuery(Name = "page")] public int? Page { get; init; }
    [FromQuery(Name = "pageSize")] public int? PageSize { get; init; }

    public string? Validate()
    {
        if (Page is < 1 || PageSize is < 1 or > 100)
            return "Số trang phải từ 1 trở lên và mỗi trang có từ 1 đến 100 sản phẩm.";
        if (Q?.Length > 120 || Category?.Length > 100 || Spec?.Length > 80 || Value?.Length > 512)
            return "Nội dung tìm kiếm hoặc bộ lọc quá dài.";
        if (string.IsNullOrWhiteSpace(Spec) != string.IsNullOrWhiteSpace(Value))
            return "Hãy gửi cùng lúc mã thông số (spec) và giá trị cần lọc (value).";
        return null;
    }
}

// Chỉ gửi thuộc tính được phép lọc. Ảnh tính năng và phụ kiện tải ở trang chi tiết.
public sealed record ShowcaseProduct(ProductCard Card)
{
    public string? MenuImage { get; set; }
    public List<string> Categories { get; } = [];
    public List<ShowcaseAttribute> Attributes { get; } = [];
}

public sealed record ShowcaseAttribute(string Code, string Name, string? Unit, string Value);

