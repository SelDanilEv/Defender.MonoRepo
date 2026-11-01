using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Defender.TravelCalendarService.Application.Geo;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public static partial class GeoCacheKeys
{
    public static readonly TimeSpan SearchTtl = TimeSpan.FromDays(30);
    public static readonly TimeSpan ReverseTtl = TimeSpan.FromDays(30);
    public static readonly TimeSpan RoadRouteTtl = TimeSpan.FromDays(7);
    public static readonly TimeSpan TransitousTtl = TimeSpan.FromDays(1);

    public static string Search(string lang, string query, double? lat, double? lon, bool autocomplete = false) =>
        $"geo:search:{lang}:{autocomplete.ToString().ToLowerInvariant()}:{NormalizeQuery(query)}:{BiasCell(lat, lon)}";

    public static string Reverse(double lat, double lng) => $"geo:reverse:{Round(lat, 5)}:{Round(lng, 5)}";

    public static string Route(string profile, IReadOnlyList<GeoPointDto> points) => $"geo:route:{profile}:{CoordinateHash(points)}";

    public static string Transitous(IReadOnlyList<GeoPointDto> points) => $"geo:route:transitous:{CoordinateHash(points)}";

    public static string NormalizeQuery(string query) => WhitespaceRun().Replace(query.Trim(), " ").ToLowerInvariant();

    public static string BiasCell(double? lat, double? lon) => lat is { } la && lon is { } lo ? $"{Round(la, 1)},{Round(lo, 1)}" : "none";

    public static string CoordinateHash(IReadOnlyList<GeoPointDto> points)
    {
        var canonical = string.Join(";", points.Select(point => $"{Round(point.Lat, 5)},{Round(point.Lng, 5)}"));
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(canonical)))[..32];
    }

    private static string Round(double value, int decimals) => (Math.Round(value, decimals, MidpointRounding.AwayFromZero) + 0.0).ToString($"F{decimals}", CultureInfo.InvariantCulture);

    [GeneratedRegex(@"\s+")]
    private static partial Regex WhitespaceRun();
}
