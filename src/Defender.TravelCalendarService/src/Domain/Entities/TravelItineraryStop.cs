using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.Services;
using Defender.TravelCalendarService.Domain.ValueObjects;
using Defender.TravelCalendarService.Domain.Serialization;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace Defender.TravelCalendarService.Domain.Entities;

[BsonIgnoreExtraElements]
public class ItineraryStop
{
    [BsonRepresentation(BsonType.String)]
    public Guid Id { get; private set; }

    public int Order { get; private set; }
    public string Name { get; private set; } = string.Empty;

    [BsonRepresentation(BsonType.String)]
    public StopKind Kind { get; private set; }

    public GeoPoint Location { get; private set; } = new(0, 0);
    public string? Address { get; private set; }
    public string? TimeZoneId { get; private set; }

    [BsonSerializer(typeof(NullableOffsetDateTimeSerializer))]
    public DateTimeOffset? ArriveAt { get; private set; }

    [BsonSerializer(typeof(NullableOffsetDateTimeSerializer))]
    public DateTimeOffset? DepartAt { get; private set; }

    public string? Notes { get; private set; }
    public string? HotelRef { get; private set; }

    private ItineraryStop()
    {
    }

    internal static ItineraryStop From(ItineraryStopDraft draft, Guid id, int order) => new()
    {
        Id = id,
        Order = order,
        Name = ItineraryFieldRules.RequireName(draft.Name),
        Kind = draft.Kind,
        Location = draft.Location,
        Address = ItineraryFieldRules.OptionalText(draft.Address, ItineraryFieldRules.MaxAddressLength, "Address"),
        TimeZoneId = ItineraryFieldRules.OptionalTimeZoneId(draft.TimeZoneId),
        ArriveAt = draft.ArriveAt,
        DepartAt = draft.DepartAt,
        Notes = ItineraryFieldRules.OptionalText(draft.Notes, ItineraryFieldRules.MaxNotesLength, "Notes"),
        HotelRef = ItineraryFieldRules.OptionalText(draft.HotelRef, ItineraryFieldRules.MaxReferenceLength, "HotelRef"),
    };

    internal void Renumber(int order) => Order = order;
}
