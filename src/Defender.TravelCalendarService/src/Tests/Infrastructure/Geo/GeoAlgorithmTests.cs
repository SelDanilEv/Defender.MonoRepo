using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Infrastructure.Geo;

namespace Defender.TravelCalendarService.Tests.Infrastructure.Geo;

public class Polyline6Tests
{
    [Fact]
    public void Decode_WhenEncodedGoogleReferenceAtPrecision5_ReturnsReferencePoints()
    {
        var points = Polyline6.Decode("_p~iF~ps|U_ulLnnqC_mqNvxq`@", 5);

        Assert.Equal(3, points.Count);
        Assert.Equal(38.5, points[0].Lat, 5);
        Assert.Equal(-120.2, points[0].Lng, 5);
        Assert.Equal(43.252, points[2].Lat, 5);
        Assert.Equal(-126.453, points[2].Lng, 5);
    }

    [Fact]
    public void Encode_WhenPrecision5ReferencePoints_ReturnsGoogleReferenceString()
    {
        var encoded = Polyline6.Encode([new GeoPointDto(38.5, -120.2), new GeoPointDto(40.7, -120.95), new GeoPointDto(43.252, -126.453)], 5);

        Assert.Equal("_p~iF~ps|U_ulLnnqC_mqNvxq`@", encoded);
    }

    [Fact]
    public void Decode_WhenRoundTrippedAtPrecision6_ReturnsOriginalPoints()
    {
        var original = new[] { new GeoPointDto(52.229712, 21.012234), new GeoPointDto(-33.865143, 151.209900), new GeoPointDto(0, 0), new GeoPointDto(-0.000001, 179.999999) };

        var decoded = Polyline6.Decode(Polyline6.Encode(original));

        Assert.Equal(original.Length, decoded.Count);
        for (var i = 0; i < original.Length; i++)
        {
            Assert.Equal(original[i].Lat, decoded[i].Lat, 6);
            Assert.Equal(original[i].Lng, decoded[i].Lng, 6);
        }
    }

    [Fact]
    public void Encode_WhenEmpty_ReturnsEmptyString()
    {
        Assert.Equal(string.Empty, Polyline6.Encode([]));
        Assert.Empty(Polyline6.Decode(string.Empty));
    }

    [Fact]
    public void Decode_WhenTruncated_ThrowsFormatException()
    {
        Assert.Throws<FormatException>(() => Polyline6.Decode("_p~iF~ps|"));
    }
}

public class PolylineSimplifierTests
{
    private static List<GeoPointDto> NoisyLine(int count) =>
        Enumerable.Range(0, count).Select(i => new GeoPointDto(50 + i * 0.0001 + Math.Sin(i * 0.7) * 0.00005, 20 + i * 0.0002 + Math.Cos(i * 1.3) * 0.00005)).ToList();

    [Fact]
    public void Simplify_WhenOverLimit_ReturnsAtMost2000PointsKeepingEndpoints()
    {
        var points = NoisyLine(10_000);

        var simplified = PolylineSimplifier.Simplify(points);

        Assert.True(simplified.Count <= 2000);
        Assert.True(simplified.Count >= 2);
        Assert.Equal(points[0], simplified[0]);
        Assert.Equal(points[^1], simplified[^1]);
    }

    [Fact]
    public void Simplify_WhenUnderLimit_ReturnsInputUnchanged()
    {
        var points = NoisyLine(100);

        Assert.Same(points, PolylineSimplifier.Simplify(points));
    }

    [Fact]
    public void DouglasPeucker_WhenPointsAreCollinear_KeepsOnlyEndpoints()
    {
        var points = Enumerable.Range(0, 50).Select(i => new GeoPointDto(10 + i * 0.001, 10 + i * 0.001)).ToList();

        var simplified = PolylineSimplifier.DouglasPeucker(points, 1);

        Assert.Equal([points[0], points[^1]], simplified);
    }

    [Fact]
    public void DouglasPeucker_WhenSharpCornerExceedsTolerance_KeepsCorner()
    {
        var corner = new GeoPointDto(10.05, 10);
        var points = new[] { new GeoPointDto(10, 10), corner, new GeoPointDto(10.05, 10.05) };

        var simplified = PolylineSimplifier.DouglasPeucker(points, 10);

        Assert.Equal(3, simplified.Count);
    }

    [Fact]
    public void Simplify_WhenOnlyTwoPoints_ReturnsBoth()
    {
        var points = new[] { new GeoPointDto(1, 1), new GeoPointDto(2, 2) };

        Assert.Equal(2, PolylineSimplifier.Simplify(points, 2).Count);
    }
}

public class GreatCircleRouterTests
{
    private static readonly GeoPointDto Warsaw = new(52.2297, 21.0122);
    private static readonly GeoPointDto Kutaisi = new(42.2679, 42.6946);

    [Fact]
    public void HaversineMeters_WhenWarsawToKutaisi_IsAbout1964Km()
    {
        var kilometers = GeoMath.HaversineMeters(Warsaw, Kutaisi) / 1000;

        Assert.InRange(kilometers, 1944, 1984);
    }

    [Fact]
    public void HaversineMeters_WhenSamePoint_IsZero()
    {
        Assert.Equal(0, GeoMath.HaversineMeters(Warsaw, Warsaw), 6);
    }

    [Fact]
    public void HaversineMeters_WhenAntipodal_IsHalfCircumference()
    {
        var meters = GeoMath.HaversineMeters(new GeoPointDto(0, 0), new GeoPointDto(0, 180));

        Assert.Equal(Math.PI * GeoMath.EarthRadiusMeters, meters, 0);
    }

    [Fact]
    public void Route_WhenFlightWarsawToKutaisi_ReturnsApproximateGreatCircle()
    {
        var response = GreatCircleRouter.Route(TransportMode.Flight, [Warsaw, Kutaisi]);

        Assert.Equal(RouteSource.GreatCircle, response.RouteSource);
        Assert.True(response.IsApproximation);
        Assert.Null(response.Notice);
        Assert.InRange(response.DistanceMeters / 1000, 1944, 1984);
        var expectedSeconds = response.DistanceMeters / (800_000.0 / 3600) + 1800;
        Assert.InRange(response.DurationSeconds, expectedSeconds - 2, expectedSeconds + 2);
        var points = Polyline6.Decode(response.Geometry);
        Assert.InRange(points.Count, 35, 50);
        Assert.Equal(Warsaw.Lat, points[0].Lat, 5);
        Assert.Equal(Kutaisi.Lng, points[^1].Lng, 5);
    }

    [Fact]
    public void Route_WhenFerry_UsesThirtyKmPerHourWithoutOverhead()
    {
        var response = GreatCircleRouter.Route(TransportMode.Ferry, [new GeoPointDto(0, 0), new GeoPointDto(0, 1)]);

        Assert.InRange(response.DurationSeconds, response.DistanceMeters / (30_000.0 / 3600) - 2, response.DistanceMeters / (30_000.0 / 3600) + 2);
    }

    [Fact]
    public void Route_WhenZeroDistance_ReturnsTwoPointsAndFlightOverheadOnly()
    {
        var response = GreatCircleRouter.Route(TransportMode.Flight, [Warsaw, Warsaw]);

        Assert.Equal(0, response.DistanceMeters);
        Assert.Equal(1800, response.DurationSeconds);
        Assert.Equal(2, Polyline6.Decode(response.Geometry).Count);
    }

    [Fact]
    public void Route_WhenAntipodal_ReturnsFinitePointsWithinBounds()
    {
        var response = GreatCircleRouter.Route(TransportMode.Flight, [new GeoPointDto(0, 0), new GeoPointDto(0, 180)]);

        var points = Polyline6.Decode(response.Geometry);
        Assert.All(points, p => Assert.True(double.IsFinite(p.Lat) && double.IsFinite(p.Lng)));
        Assert.InRange(points.Count, 2, 500);
        Assert.InRange(response.DistanceMeters / 1000, 20_000, 20_030);
    }

    [Fact]
    public void SampleSegment_WhenVeryLong_NeverExceeds500Points()
    {
        var points = GreatCircleRouter.SampleSegment(new GeoPointDto(0, 0), new GeoPointDto(0, 179), 1e9);

        Assert.Equal(500, points.Count);
    }

    [Fact]
    public void SampleSegment_WhenShort_ReturnsTwoPoints()
    {
        var points = GreatCircleRouter.SampleSegment(Warsaw, new GeoPointDto(52.23, 21.013), 100);

        Assert.Equal(2, points.Count);
    }

    [Fact]
    public void Straight_WhenOtherMode_IsApproximateWithPointsOnLine()
    {
        var response = RouteGeometry.Straight([Warsaw, Kutaisi]);

        Assert.Equal(RouteSource.Straight, response.RouteSource);
        Assert.True(response.IsApproximation);
        Assert.Equal(2, Polyline6.Decode(response.Geometry).Count);
    }
}

public class GeoCacheKeysTests
{
    [Fact]
    public void NormalizeQuery_WhenMixedCaseAndWhitespace_TrimsLowersAndCollapses()
    {
        Assert.Equal("kutaisi airport", GeoCacheKeys.NormalizeQuery("  Kutaisi \t  AIRPORT  "));
    }

    [Fact]
    public void Search_WhenBiasMissing_UsesNone()
    {
        Assert.Equal("geo:search:en:false:warsaw:none", GeoCacheKeys.Search("en", "Warsaw", null, null));
    }

    [Fact]
    public void Search_WhenBiasProvided_RoundsToOneDecimalInvariant()
    {
        var previous = Thread.CurrentThread.CurrentCulture;
        Thread.CurrentThread.CurrentCulture = new System.Globalization.CultureInfo("de-DE");
        try
        {
            Assert.Equal("geo:search:ru:false:tbilisi:41.7,44.8", GeoCacheKeys.Search("ru", "Tbilisi", 41.6938, 44.8015));
        }
        finally
        {
            Thread.CurrentThread.CurrentCulture = previous;
        }
    }

    [Fact]
    public void BiasCell_WhenSmallNegativeValue_DoesNotProduceNegativeZero()
    {
        Assert.Equal("0.0,0.0", GeoCacheKeys.BiasCell(-0.01, 0.01));
    }

    [Fact]
    public void Reverse_WhenCalled_RoundsToFiveDecimals()
    {
        Assert.Equal("geo:reverse:52.22971:21.01223", GeoCacheKeys.Reverse(52.229712, 21.012234));
    }

    [Fact]
    public void CoordinateHash_WhenCoordinatesDifferBeyondFiveDecimals_IsEqualAnd32HexChars()
    {
        var a = GeoCacheKeys.CoordinateHash([new GeoPointDto(52.2297101, 21.0122), new GeoPointDto(1, 2)]);
        var b = GeoCacheKeys.CoordinateHash([new GeoPointDto(52.2297099, 21.0122), new GeoPointDto(1, 2)]);

        Assert.Equal(a, b);
        Assert.Equal(32, a.Length);
        Assert.Matches("^[0-9a-f]{32}$", a);
    }

    [Fact]
    public void CoordinateHash_WhenOrderDiffers_IsDifferent()
    {
        var a = GeoCacheKeys.CoordinateHash([new GeoPointDto(1, 2), new GeoPointDto(3, 4)]);
        var b = GeoCacheKeys.CoordinateHash([new GeoPointDto(3, 4), new GeoPointDto(1, 2)]);

        Assert.NotEqual(a, b);
    }

    [Fact]
    public void Keys_WhenBuilt_FollowContractFormats()
    {
        var points = new[] { new GeoPointDto(1, 2), new GeoPointDto(3, 4) };

        Assert.Equal($"geo:route:car:{GeoCacheKeys.CoordinateHash(points)}", GeoCacheKeys.Route("car", points));
        Assert.Equal($"geo:route:transitous:{GeoCacheKeys.CoordinateHash(points)}", GeoCacheKeys.Transitous(points));
    }
}

public class OsmKindMapperTests
{
    [Theory]
    [InlineData("aeroway", "aerodrome", StopKind.Airport)]
    [InlineData("railway", "station", StopKind.Station)]
    [InlineData("railway", "halt", StopKind.Station)]
    [InlineData("amenity", "ferry_terminal", StopKind.Port)]
    [InlineData("man_made", "harbour", StopKind.Port)]
    [InlineData("tourism", "hotel", StopKind.Hotel)]
    [InlineData("tourism", "guest_house", StopKind.Hotel)]
    [InlineData("place", "city", StopKind.City)]
    [InlineData("place", "village", StopKind.City)]
    [InlineData("tourism", "attraction", StopKind.Place)]
    [InlineData("historic", "castle", StopKind.Place)]
    [InlineData("leisure", "park", StopKind.Place)]
    [InlineData("amenity", "restaurant", StopKind.Place)]
    [InlineData("highway", "residential", StopKind.Other)]
    [InlineData(null, null, StopKind.Other)]
    public void Map_WhenOsmTag_ReturnsSuggestedKind(string? key, string? value, StopKind expected)
    {
        Assert.Equal(expected, OsmKindMapper.Map(key, value));
    }
}
