using System.Text.Json;
using System.Text.Json.Nodes;
using Defender.Portal.Application.DTOs.HealthCare;
using Defender.Portal.Application.DTOs.TravelCalendar;
using Defender.Portal.Application.Models.ApiRequests.TravelCalendar;
using Defender.Portal.WebUI;
using Microsoft.AspNetCore.Mvc;

namespace Defender.Portal.Tests.Models;

public sealed class TravelRequestJsonContractTests
{
    private static readonly JsonSerializerOptions SerializerOptions = CreateSerializerOptions();

    public static IEnumerable<object[]> MutationRequests()
    {
        foreach (var (requestType, request) in CreateMutationRequests())
        {
            yield return [requestType, JsonSerializer.Serialize(request, requestType, SerializerOptions)];
        }
    }

    public static IEnumerable<object[]> MutationRequestsWithoutExpectedVersion()
    {
        foreach (var (requestType, request) in CreateMutationRequests())
        {
            var payload = JsonSerializer.SerializeToNode(request, requestType, SerializerOptions)!.AsObject();
            payload.Remove("expectedVersion");
            yield return [requestType, payload.ToJsonString()];
        }
    }

    public static IEnumerable<object[]> NumericEnumInputs()
    {
        var replace = CreateReplaceRequest();
        yield return [typeof(ReplaceItineraryRequest), Serialize(replace), new[] { "stops", "0", "kind" }];
        yield return [typeof(ReplaceItineraryRequest), Serialize(replace), new[] { "legs", "0", "mode" }];
        yield return [typeof(ReplaceItineraryRequest), Serialize(replace), new[] { "legs", "0", "routeSource" }];
        yield return [typeof(ReplaceItineraryRequest), Serialize(replace), new[] { "legs", "0", "status" }];

        var route = CreateRouteRequest();
        yield return [typeof(RoutePreviewRequest), Serialize(route), new[] { "mode" }];
    }

    public static IEnumerable<object[]> OptionalDateTimeInputs()
    {
        var replace = CreateReplaceRequest();
        var payload = Serialize(replace);
        yield return [typeof(ReplaceItineraryRequest), payload, new[] { "stops", "0", "arriveAt" }];
        yield return [typeof(ReplaceItineraryRequest), payload, new[] { "stops", "0", "departAt" }];
        yield return [typeof(ReplaceItineraryRequest), payload, new[] { "legs", "0", "departAt" }];
        yield return [typeof(ReplaceItineraryRequest), payload, new[] { "legs", "0", "arriveAt" }];
        yield return [typeof(ReplaceItineraryRequest), payload, new[] { "places", "0", "plannedStart" }];

        var route = CreateRouteRequest();
        yield return [typeof(RoutePreviewRequest), Serialize(route), new[] { "departAt" }];
    }

    public static IEnumerable<object[]> NonIsoDateTimeInputs()
    {
        var invalidValues = new[]
        {
            "11/01/2026 07:55 +01:00",
            "2026-11-01 07:55:00+01:00",
            "2026-11-01T07:55:00+01:00 ",
            "2026-11-01T07:55:00+01:00\n",
            "2026-11-01T07:55:00+01:00\t"
        };

        foreach (var input in OptionalDateTimeInputs())
        {
            foreach (var invalidValue in invalidValues)
            {
                yield return [input[0], input[1], input[2], invalidValue];
            }
        }
    }

    public static IEnumerable<object[]> IsoDateTimeInputs()
    {
        var validValues = new[]
        {
            "2026-12-10T07:55:00Z",
            "2026-12-10t07:55:00z",
            "2026-12-10T07:55:00.1234567+01:00",
            "2026-12-10T07:55:00.123456789+01:00",
            "2026-12-10T07:55:00-05:30"
        };

        foreach (var input in OptionalDateTimeInputs())
        {
            foreach (var validValue in validValues)
            {
                yield return [input[0], input[1], input[2], validValue];
            }
        }
    }

    [Theory]
    [MemberData(nameof(MutationRequestsWithoutExpectedVersion))]
    public void DeserializeMutation_WhenExpectedVersionIsMissing_ThrowsJsonException(Type requestType, string payload)
    {
        Assert.Throws<JsonException>(() => JsonSerializer.Deserialize(payload, requestType, SerializerOptions));
    }

    [Theory]
    [MemberData(nameof(MutationRequests))]
    public void DeserializeMutation_WhenExpectedVersionIsZero_AcceptsZero(Type requestType, string payload)
    {
        var request = JsonSerializer.Deserialize(payload, requestType, SerializerOptions)!;
        var expectedVersion = (long)requestType.GetProperty(nameof(DeleteItineraryItemRequest.ExpectedVersion))!.GetValue(request)!;

        Assert.Equal(0, expectedVersion);
    }

    [Theory]
    [MemberData(nameof(NumericEnumInputs))]
    public void DeserializeTravelRequest_WhenEnumIsNumeric_ThrowsJsonException(Type requestType, string payload, string[] propertyPath)
    {
        var numericPayload = ReplaceJsonValue(payload, propertyPath, JsonValue.Create(1));

        Assert.Throws<JsonException>(() => JsonSerializer.Deserialize(numericPayload, requestType, SerializerOptions));
    }

    [Theory]
    [MemberData(nameof(OptionalDateTimeInputs))]
    public void DeserializeTravelRequest_WhenOptionalTimeHasNoOffset_ThrowsJsonException(Type requestType, string payload, string[] propertyPath)
    {
        var offsetlessPayload = ReplaceJsonValue(payload, propertyPath, JsonValue.Create("2026-12-10T07:55:00"));

        Assert.Throws<JsonException>(() => JsonSerializer.Deserialize(offsetlessPayload, requestType, SerializerOptions));
    }

    [Theory]
    [MemberData(nameof(NonIsoDateTimeInputs))]
    public void DeserializeTravelRequest_WhenOptionalTimeIsNotIso8601_ThrowsJsonException(Type requestType, string payload, string[] propertyPath, string value)
    {
        var invalidPayload = ReplaceJsonValue(payload, propertyPath, JsonValue.Create(value));

        Assert.Throws<JsonException>(() => JsonSerializer.Deserialize(invalidPayload, requestType, SerializerOptions));
    }

    [Theory]
    [MemberData(nameof(IsoDateTimeInputs))]
    public void DeserializeTravelRequest_WhenOptionalTimeIsIso8601_AcceptsValue(Type requestType, string payload, string[] propertyPath, string value)
    {
        var validPayload = ReplaceJsonValue(payload, propertyPath, JsonValue.Create(value));

        Assert.NotNull(JsonSerializer.Deserialize(validPayload, requestType, SerializerOptions));
    }

    [Theory]
    [MemberData(nameof(OptionalDateTimeInputs))]
    public void DeserializeTravelRequest_WhenOptionalTimeIsNull_AcceptsNull(Type requestType, string payload, string[] propertyPath)
    {
        var nullPayload = ReplaceJsonValue(payload, propertyPath, null);

        Assert.NotNull(JsonSerializer.Deserialize(nullPayload, requestType, SerializerOptions));
    }

    [Theory]
    [MemberData(nameof(OptionalDateTimeInputs))]
    public void DeserializeTravelRequest_WhenOptionalTimeHasOffset_PreservesOffset(Type requestType, string payload, string[] propertyPath)
    {
        var offsetPayload = ReplaceJsonValue(payload, propertyPath, JsonValue.Create("2026-12-10T07:55:00+01:00"));
        var request = JsonSerializer.Deserialize(offsetPayload, requestType, SerializerOptions)!;
        var roundTrip = JsonSerializer.Serialize(request, requestType, SerializerOptions);

        Assert.Equal("2026-12-10T07:55:00+01:00", GetJsonValue(roundTrip, propertyPath));
    }

    [Fact]
    public void DeserializeRoute_WhenModeIsContractString_AcceptsValue()
    {
        var request = JsonSerializer.Deserialize<RoutePreviewRequest>(Serialize(CreateRouteRequest()), SerializerOptions)!;

        Assert.Equal(TransportMode.Train, request.Mode);
    }

    [Fact]
    public void DeserializeRoute_WhenModeNameIsNotExact_ThrowsJsonException()
    {
        var payload = ReplaceJsonValue(Serialize(CreateRouteRequest()), ["mode"], JsonValue.Create("train"));

        Assert.Throws<JsonException>(() => JsonSerializer.Deserialize<RoutePreviewRequest>(payload, SerializerOptions));
    }

    [Fact]
    public void DeserializeUnscopedEnum_WhenNumericValue_PreservesExistingSerializerBehavior()
    {
        Assert.Equal((TransportMode)1, JsonSerializer.Deserialize<TransportMode>("1", SerializerOptions));
        Assert.Equal(PortalHealthEventType.Medication, JsonSerializer.Deserialize<PortalHealthEventType>("1", SerializerOptions));
    }

    private static JsonSerializerOptions CreateSerializerOptions()
    {
        var options = new JsonOptions();
        ConfigureServices.ConfigureJsonOptions(options);
        return options.JsonSerializerOptions;
    }

    private static IEnumerable<(Type RequestType, object Request)> CreateMutationRequests()
    {
        var replace = CreateReplaceRequest();
        yield return (typeof(ReplaceItineraryRequest), replace);
        yield return (typeof(UpsertStopRequest), new UpsertStopRequest(0, CreateStop()));
        yield return (typeof(UpsertLegRequest), new UpsertLegRequest(0, CreateLeg()));
        yield return (typeof(UpsertPlaceRequest), new UpsertPlaceRequest(0, CreatePlace()));
        yield return (typeof(ReorderStopsRequest), new ReorderStopsRequest(0, Array.Empty<Guid>()));
        yield return (typeof(ComputeLegRouteRequest), new ComputeLegRouteRequest(0));
        yield return (typeof(DeleteItineraryItemRequest), new DeleteItineraryItemRequest(0));
    }

    private static ReplaceItineraryRequest CreateReplaceRequest()
        => new(0, null, [CreateStop()], [CreateLeg()], [CreatePlace()]);

    private static ItineraryStopInput CreateStop()
        => new(
            Guid.Parse("10000000-0000-4000-8000-000000000001"),
            1,
            "Warsaw",
            StopKind.City,
            new GeoPointDto(52.2297, 21.0122),
            null,
            "Europe/Warsaw",
            Timestamp(7),
            Timestamp(8),
            null,
            null);

    private static ItineraryLegInput CreateLeg()
        => new(
            Guid.Parse("20000000-0000-4000-8000-000000000001"),
            Guid.Parse("10000000-0000-4000-8000-000000000001"),
            Guid.Parse("10000000-0000-4000-8000-000000000002"),
            TransportMode.Train,
            Timestamp(9),
            Timestamp(10),
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            RouteSource.Manual,
            LegStatus.Planned,
            null);

    private static ItineraryPlaceInput CreatePlace()
        => new(
            Guid.Parse("30000000-0000-4000-8000-000000000001"),
            "Museum",
            new GeoPointDto(52.23, 21.01),
            "sight",
            null,
            Timestamp(11),
            60,
            false,
            false,
            null,
            null);

    private static RoutePreviewRequest CreateRouteRequest()
        => new(TransportMode.Train, [new GeoPointDto(52.23, 21.01), new GeoPointDto(52.24, 21.02)], Timestamp(9));

    private static DateTimeOffset Timestamp(int hour)
        => new(2026, 12, 10, hour, 55, 0, TimeSpan.FromHours(1));

    private static string Serialize<T>(T request)
        => JsonSerializer.Serialize(request, SerializerOptions);

    private static string ReplaceJsonValue(string payload, IReadOnlyList<string> propertyPath, JsonNode? value)
    {
        var root = JsonNode.Parse(payload)!;
        var parent = root;
        foreach (var segment in propertyPath.Take(propertyPath.Count - 1))
        {
            parent = GetChild(parent, segment);
        }

        SetChild(parent, propertyPath[^1], value);
        return root.ToJsonString();
    }

    private static string? GetJsonValue(string payload, IReadOnlyList<string> propertyPath)
    {
        var node = JsonNode.Parse(payload)!;
        foreach (var segment in propertyPath)
        {
            node = GetChild(node, segment);
        }

        return node.GetValue<string>();
    }

    private static JsonNode GetChild(JsonNode parent, string segment)
        => parent switch
        {
            JsonObject properties => properties[segment]!,
            JsonArray items => items[int.Parse(segment)]!,
            _ => throw new InvalidOperationException("JSON path traversed a scalar value.")
        };

    private static void SetChild(JsonNode parent, string segment, JsonNode? value)
    {
        if (parent is JsonObject properties)
        {
            properties[segment] = value;
            return;
        }

        if (parent is JsonArray items)
        {
            items[int.Parse(segment)] = value;
            return;
        }

        throw new InvalidOperationException("JSON path ended at a scalar value.");
    }
}
