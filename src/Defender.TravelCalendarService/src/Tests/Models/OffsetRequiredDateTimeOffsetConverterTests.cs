using System.Text.Json;
using Defender.TravelCalendarService.Application.Models.Requests.Itinerary;

namespace Defender.TravelCalendarService.Tests.Models;

public class OffsetRequiredDateTimeOffsetConverterTests
{
    private static readonly JsonSerializerOptions Options = new() { PropertyNameCaseInsensitive = true };

    private sealed record Holder(
        [property: System.Text.Json.Serialization.JsonConverter(typeof(OffsetRequiredDateTimeOffsetConverter))] DateTimeOffset Value,
        [property: System.Text.Json.Serialization.JsonConverter(typeof(OffsetRequiredNullableDateTimeOffsetConverter))] DateTimeOffset? Optional);

    private static Holder Deserialize(string value, string optional = "null")
        => JsonSerializer.Deserialize<Holder>($$"""{"value":{{value}},"optional":{{optional}}}""", Options)!;

    [Theory]
    [InlineData("\"2026-12-10T05:00:00Z\"", 0)]
    [InlineData("\"2026-12-10T05:00:00+01:00\"", 60)]
    [InlineData("\"2026-12-10T05:00:00+04:00\"", 240)]
    [InlineData("\"2026-12-10T05:00:00-05:00\"", -300)]
    public void Read_WhenOffsetIsExplicit_PreservesOffset(string json, int expectedOffsetMinutes)
    {
        var result = Deserialize(json);

        Assert.Equal(TimeSpan.FromMinutes(expectedOffsetMinutes), result.Value.Offset);
        Assert.Equal(5, result.Value.Hour);
    }

    [Theory]
    [InlineData("\"2026-12-10T05:00:00\"")]
    [InlineData("\"2026-12-10\"")]
    [InlineData("\"not a date\"")]
    [InlineData("12345")]
    public void Read_WhenOffsetIsMissingOrInvalid_ThrowsJsonException(string json)
    {
        Assert.Throws<JsonException>(() => Deserialize(json));
    }

    [Fact]
    public void ReadNullable_WhenNull_ReturnsNull()
    {
        Assert.Null(Deserialize("\"2026-12-10T05:00:00Z\"").Optional);
    }

    [Fact]
    public void ReadNullable_WhenOffsetIsExplicit_ReturnsValue()
    {
        var result = Deserialize("\"2026-12-10T05:00:00Z\"", "\"2026-12-10T07:00:00+04:00\"");

        Assert.Equal(TimeSpan.FromHours(4), result.Optional!.Value.Offset);
    }

    [Fact]
    public void ReadNullable_WhenOffsetIsMissing_ThrowsJsonException()
    {
        Assert.Throws<JsonException>(() => Deserialize("\"2026-12-10T05:00:00Z\"", "\"2026-12-10T07:00:00\""));
    }

    [Fact]
    public void Deserialize_WhenReplaceRequestStopTimeHasNoOffset_ThrowsJsonException()
    {
        Assert.Throws<JsonException>(() => JsonSerializer.Deserialize<ReplaceItineraryRequest>(ReplaceJson("2026-12-10T05:00:00"), ReplaceOptions));
    }

    [Fact]
    public void Deserialize_WhenReplaceRequestStopTimeHasOffset_PreservesOffset()
    {
        var request = JsonSerializer.Deserialize<ReplaceItineraryRequest>(ReplaceJson("2026-12-10T05:00:00+04:00"), ReplaceOptions)!;

        Assert.Equal(TimeSpan.FromHours(4), request.Stops[0].ArriveAt!.Value.Offset);
    }

    private static readonly JsonSerializerOptions ReplaceOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new System.Text.Json.Serialization.JsonStringEnumConverter() }
    };

    private static string ReplaceJson(string arriveAt) => $$"""
        {"expectedVersion":1,"defaultTimeZoneId":null,"legs":[],"places":[],
         "stops":[{"name":"A","kind":"Hotel","location":{"lat":1,"lng":2},"arriveAt":"{{arriveAt}}"}]}
        """;
}
