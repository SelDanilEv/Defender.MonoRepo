using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.Services;
using Defender.TravelCalendarService.Domain.Serialization;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace Defender.TravelCalendarService.Domain.Entities;

[BsonIgnoreExtraElements]
public class ItineraryLeg
{
    [BsonRepresentation(BsonType.String)]
    public Guid Id { get; private set; }

    [BsonRepresentation(BsonType.String)]
    public Guid FromStopId { get; private set; }

    [BsonRepresentation(BsonType.String)]
    public Guid ToStopId { get; private set; }

    [BsonRepresentation(BsonType.String)]
    public TransportMode Mode { get; private set; }

    [BsonSerializer(typeof(NullableOffsetDateTimeSerializer))]
    public DateTimeOffset? DepartAt { get; private set; }

    [BsonSerializer(typeof(NullableOffsetDateTimeSerializer))]
    public DateTimeOffset? ArriveAt { get; private set; }

    public string? Carrier { get; private set; }
    public string? Number { get; private set; }
    public string? BookingRef { get; private set; }
    public string? BookingUrl { get; private set; }
    public decimal? CostAmount { get; private set; }
    public string? CurrencyCode { get; private set; }
    public int? DistanceMeters { get; private set; }
    public int? DurationSeconds { get; private set; }
    public string? Geometry { get; private set; }

    [BsonRepresentation(BsonType.String)]
    public RouteSource RouteSource { get; private set; }

    [BsonRepresentation(BsonType.String)]
    public LegStatus Status { get; private set; }

    public string? Notes { get; private set; }

    private ItineraryLeg()
    {
    }

    internal static ItineraryLeg From(ItineraryLegDraft draft, Guid id, IReadOnlySet<Guid> knownStopIds)
    {
        if (draft.FromStopId == draft.ToStopId)
        {
            throw ItineraryFieldRules.Invalid(TravelItineraryErrorCodes.LegSameStop, "A leg must connect two different stops.");
        }

        if (!knownStopIds.Contains(draft.FromStopId) || !knownStopIds.Contains(draft.ToStopId))
        {
            throw ItineraryFieldRules.Invalid(TravelItineraryErrorCodes.StopNotFound, "A leg references a stop that does not exist.");
        }

        var (amount, currency) = ItineraryFieldRules.CostWithCurrency(draft.CostAmount, draft.CurrencyCode);
        return new()
        {
            Id = id,
            FromStopId = draft.FromStopId,
            ToStopId = draft.ToStopId,
            Mode = draft.Mode,
            DepartAt = draft.DepartAt,
            ArriveAt = draft.ArriveAt,
            Carrier = ItineraryFieldRules.OptionalText(draft.Carrier, ItineraryFieldRules.MaxReferenceLength, "Carrier"),
            Number = ItineraryFieldRules.OptionalText(draft.Number, ItineraryFieldRules.MaxReferenceLength, "Number"),
            BookingRef = ItineraryFieldRules.OptionalText(draft.BookingRef, ItineraryFieldRules.MaxReferenceLength, "BookingRef"),
            BookingUrl = ItineraryFieldRules.OptionalHttpUrl(draft.BookingUrl, "BookingUrl"),
            CostAmount = amount,
            CurrencyCode = currency,
            DistanceMeters = ItineraryFieldRules.NonNegative(draft.DistanceMeters, "DistanceMeters"),
            DurationSeconds = ItineraryFieldRules.NonNegative(draft.DurationSeconds, "DurationSeconds"),
            Geometry = ItineraryFieldRules.OptionalText(draft.Geometry, int.MaxValue, "Geometry"),
            RouteSource = draft.RouteSource ?? RouteSource.Manual,
            Status = draft.Status,
            Notes = ItineraryFieldRules.OptionalText(draft.Notes, ItineraryFieldRules.MaxNotesLength, "Notes"),
        };
    }

    internal void ApplyRoute(string geometry, int distanceMeters, int durationSeconds, RouteSource routeSource)
    {
        Geometry = ItineraryFieldRules.OptionalText(geometry, int.MaxValue, "Geometry");
        DistanceMeters = ItineraryFieldRules.NonNegative(distanceMeters, "DistanceMeters");
        DurationSeconds = ItineraryFieldRules.NonNegative(durationSeconds, "DurationSeconds");
        RouteSource = routeSource;
    }
}
