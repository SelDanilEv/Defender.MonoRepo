using Defender.TravelCalendarService.Domain.Services;
using Defender.TravelCalendarService.Domain.ValueObjects;
using Defender.TravelCalendarService.Domain.Serialization;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace Defender.TravelCalendarService.Domain.Entities;

[BsonIgnoreExtraElements]
public class ItineraryPlace
{
    [BsonRepresentation(BsonType.String)]
    public Guid Id { get; private set; }

    public string Name { get; private set; } = string.Empty;
    public GeoPoint Location { get; private set; } = new(0, 0);
    public string? Category { get; private set; }

    [BsonRepresentation(BsonType.String)]
    public Guid? NearStopId { get; private set; }

    [BsonSerializer(typeof(NullableOffsetDateTimeSerializer))]
    public DateTimeOffset? PlannedStart { get; private set; }

    public int? PlannedDurationMinutes { get; private set; }
    public bool IsMustVisit { get; private set; }
    public bool IsVisited { get; private set; }
    public string? Url { get; private set; }
    public string? Notes { get; private set; }

    private ItineraryPlace()
    {
    }

    internal static ItineraryPlace From(ItineraryPlaceDraft draft, Guid id, IReadOnlySet<Guid> knownStopIds)
    {
        if (draft.NearStopId is { } nearStopId && !knownStopIds.Contains(nearStopId))
        {
            throw ItineraryFieldRules.Invalid(TravelItineraryErrorCodes.StopNotFound, "A place references a stop that does not exist.");
        }

        return new()
        {
            Id = id,
            Name = ItineraryFieldRules.RequireName(draft.Name),
            Location = draft.Location,
            Category = ItineraryFieldRules.OptionalText(draft.Category, ItineraryFieldRules.MaxReferenceLength, "Category"),
            NearStopId = draft.NearStopId,
            PlannedStart = draft.PlannedStart,
            PlannedDurationMinutes = ItineraryFieldRules.NonNegative(draft.PlannedDurationMinutes, "PlannedDurationMinutes"),
            IsMustVisit = draft.IsMustVisit,
            IsVisited = draft.IsVisited,
            Url = ItineraryFieldRules.OptionalHttpUrl(draft.Url, "Url"),
            Notes = ItineraryFieldRules.OptionalText(draft.Notes, ItineraryFieldRules.MaxNotesLength, "Notes"),
        };
    }

    internal void ClearNearStop() => NearStopId = null;
}
