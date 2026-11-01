using Defender.Common.Entities;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.Exceptions;
using Defender.TravelCalendarService.Domain.Services;
using Defender.TravelCalendarService.Domain.ValueObjects;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace Defender.TravelCalendarService.Domain.Entities;

[BsonIgnoreExtraElements]
public class TravelItinerary : IBaseModel
{
    [BsonElement("Stops")]
    private List<ItineraryStop> _stops = [];

    [BsonElement("Legs")]
    private List<ItineraryLeg> _legs = [];

    [BsonElement("Places")]
    private List<ItineraryPlace> _places = [];

    [BsonId]
    [BsonRepresentation(BsonType.String)]
    public Guid Id { get; set; } = Guid.NewGuid();

    [BsonRepresentation(BsonType.String)]
    public Guid EventId { get; private set; }

    [BsonRepresentation(BsonType.String)]
    public Guid OwnerUserId { get; private set; }

    public long Version { get; private set; }
    public string? DefaultTimeZoneId { get; private set; }

    [BsonRepresentation(BsonType.DateTime)]
    public DateTimeOffset CreatedAtUtc { get; private set; }

    [BsonRepresentation(BsonType.DateTime)]
    public DateTimeOffset UpdatedAtUtc { get; private set; }

    [BsonIgnore]
    public IReadOnlyList<ItineraryStop> Stops => _stops;

    [BsonIgnore]
    public IReadOnlyList<ItineraryLeg> Legs => _legs;

    [BsonIgnore]
    public IReadOnlyList<ItineraryPlace> Places => _places;

    private TravelItinerary()
    {
    }

    public static TravelItinerary Create(Guid eventId, Guid ownerUserId, DateTimeOffset now) => new()
    {
        EventId = eventId,
        OwnerUserId = ownerUserId,
        CreatedAtUtc = now,
        UpdatedAtUtc = now,
    };

    public IReadOnlyList<ItineraryStop> OrderedStops()
        => _stops.Select((stop, index) => (stop, index)).OrderBy(item => item.stop.Order).ThenBy(item => item.index).Select(item => item.stop).ToList();

    public ItineraryAnalysis Analyze(DateOnly? tripStartDate, DateOnly? tripEndDate)
        => ItineraryAnalyzer.Analyze(this, tripStartDate, tripEndDate);

    public void Replace(
        string? defaultTimeZoneId,
        IReadOnlyList<ItineraryStopDraft> stops,
        IReadOnlyList<ItineraryLegDraft> legs,
        IReadOnlyList<ItineraryPlaceDraft> places,
        DateTimeOffset now)
    {
        ItineraryFieldRules.EnsureLimit(stops.Count, ItineraryFieldRules.MaxStops, TravelItineraryErrorCodes.StopLimitExceeded, "stops");
        ItineraryFieldRules.EnsureLimit(legs.Count, ItineraryFieldRules.MaxLegs, TravelItineraryErrorCodes.LegLimitExceeded, "legs");
        ItineraryFieldRules.EnsureLimit(places.Count, ItineraryFieldRules.MaxPlaces, TravelItineraryErrorCodes.PlaceLimitExceeded, "places");

        var newDefaultTimeZoneId = ItineraryFieldRules.OptionalTimeZoneId(defaultTimeZoneId);
        var newStops = stops
            .Select((draft, index) => ItineraryStop.From(draft, draft.Id ?? Guid.NewGuid(), draft.Order ?? index))
            .ToList();
        EnsureUniqueIds(newStops.Select(item => item.Id));
        var stopIds = newStops.Select(item => item.Id).ToHashSet();

        var newLegs = legs.Select(draft => ItineraryLeg.From(draft, draft.Id ?? Guid.NewGuid(), stopIds)).ToList();
        EnsureUniqueIds(newLegs.Select(item => item.Id));
        var newPlaces = places.Select(draft => ItineraryPlace.From(draft, draft.Id ?? Guid.NewGuid(), stopIds)).ToList();
        EnsureUniqueIds(newPlaces.Select(item => item.Id));

        DefaultTimeZoneId = newDefaultTimeZoneId;
        _stops = newStops;
        _legs = newLegs;
        _places = newPlaces;
        Touch(now);
    }

    public ItineraryStop UpsertStop(ItineraryStopDraft draft, DateTimeOffset now)
    {
        var id = draft.Id ?? Guid.NewGuid();
        var existingIndex = _stops.FindIndex(item => item.Id == id);
        if (existingIndex < 0)
        {
            ItineraryFieldRules.EnsureLimit(_stops.Count + 1, ItineraryFieldRules.MaxStops, TravelItineraryErrorCodes.StopLimitExceeded, "stops");
        }

        var order = draft.Order ?? (existingIndex < 0 ? _stops.Count : _stops[existingIndex].Order);
        var stop = ItineraryStop.From(draft, id, order);
        if (existingIndex < 0)
        {
            _stops.Add(stop);
        }
        else
        {
            _stops[existingIndex] = stop;
        }

        Touch(now);
        return stop;
    }

    public ItineraryLeg UpsertLeg(ItineraryLegDraft draft, DateTimeOffset now)
    {
        var id = draft.Id ?? Guid.NewGuid();
        var existingIndex = _legs.FindIndex(item => item.Id == id);
        if (existingIndex < 0)
        {
            ItineraryFieldRules.EnsureLimit(_legs.Count + 1, ItineraryFieldRules.MaxLegs, TravelItineraryErrorCodes.LegLimitExceeded, "legs");
        }

        var leg = ItineraryLeg.From(draft, id, _stops.Select(item => item.Id).ToHashSet());
        if (existingIndex < 0)
        {
            _legs.Add(leg);
        }
        else
        {
            _legs[existingIndex] = leg;
        }

        Touch(now);
        return leg;
    }

    public ItineraryPlace UpsertPlace(ItineraryPlaceDraft draft, DateTimeOffset now)
    {
        var id = draft.Id ?? Guid.NewGuid();
        var existingIndex = _places.FindIndex(item => item.Id == id);
        if (existingIndex < 0)
        {
            ItineraryFieldRules.EnsureLimit(_places.Count + 1, ItineraryFieldRules.MaxPlaces, TravelItineraryErrorCodes.PlaceLimitExceeded, "places");
        }

        var place = ItineraryPlace.From(draft, id, _stops.Select(item => item.Id).ToHashSet());
        if (existingIndex < 0)
        {
            _places.Add(place);
        }
        else
        {
            _places[existingIndex] = place;
        }

        Touch(now);
        return place;
    }

    public void RemoveStop(Guid stopId, bool cascade, DateTimeOffset now)
    {
        if (_stops.All(item => item.Id != stopId))
        {
            throw NotFound("Stop");
        }

        var connectedLegs = _legs.Where(item => item.FromStopId == stopId || item.ToStopId == stopId).ToList();
        if (connectedLegs.Count > 0 && !cascade)
        {
            throw new TravelCalendarConflictException(TravelItineraryErrorCodes.StopHasLegs, "The stop is used by legs. Remove them first or delete with cascade.");
        }

        _legs.RemoveAll(item => item.FromStopId == stopId || item.ToStopId == stopId);
        foreach (var place in _places.Where(item => item.NearStopId == stopId))
        {
            place.ClearNearStop();
        }

        _stops.RemoveAll(item => item.Id == stopId);
        var position = 0;
        foreach (var stop in OrderedStops())
        {
            stop.Renumber(position++);
        }

        Touch(now);
    }

    public void RemoveLeg(Guid legId, DateTimeOffset now)
    {
        if (_legs.RemoveAll(item => item.Id == legId) == 0)
        {
            throw NotFound("Leg");
        }

        Touch(now);
    }

    public void RemovePlace(Guid placeId, DateTimeOffset now)
    {
        if (_places.RemoveAll(item => item.Id == placeId) == 0)
        {
            throw NotFound("Place");
        }

        Touch(now);
    }

    public void ReorderStops(IReadOnlyList<Guid> orderedStopIds, DateTimeOffset now)
    {
        var currentIds = _stops.Select(item => item.Id).ToHashSet();
        if (orderedStopIds.Count != currentIds.Count || !currentIds.SetEquals(orderedStopIds))
        {
            throw ItineraryFieldRules.Invalid(TravelItineraryErrorCodes.ReorderMismatch, "The ordered list must contain every stop id exactly once.");
        }

        var stopsById = _stops.ToDictionary(item => item.Id);
        _stops = orderedStopIds.Select((id, index) =>
        {
            var stop = stopsById[id];
            stop.Renumber(index);
            return stop;
        }).ToList();
        Touch(now);
    }

    public void SetLegRoute(Guid legId, string geometry, int distanceMeters, int durationSeconds, RouteSource routeSource, DateTimeOffset now)
    {
        var leg = _legs.FirstOrDefault(item => item.Id == legId) ?? throw NotFound("Leg");
        leg.ApplyRoute(geometry, distanceMeters, durationSeconds, routeSource);
        Touch(now);
    }

    private static void EnsureUniqueIds(IEnumerable<Guid> ids)
    {
        var seen = new HashSet<Guid>();
        if (ids.Any(id => !seen.Add(id)))
        {
            throw ItineraryFieldRules.Invalid(TravelItineraryErrorCodes.DuplicateId, "Ids must be unique within a list.");
        }
    }

    private static TravelCalendarNotFoundException NotFound(string itemName) => new($"{itemName} was not found in the itinerary.");

    private void Touch(DateTimeOffset now)
    {
        Version++;
        UpdatedAtUtc = now;
    }
}
