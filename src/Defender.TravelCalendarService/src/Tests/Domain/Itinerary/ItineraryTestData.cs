using System.Globalization;
using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.ValueObjects;

namespace Defender.TravelCalendarService.Tests.Domain.Itinerary;

internal static class ItineraryTestData
{
    public const string Warsaw = "Europe/Warsaw";
    public const string Tbilisi = "Asia/Tbilisi";

    public static readonly DateTimeOffset Now = new(2026, 11, 1, 12, 0, 0, TimeSpan.Zero);
    public static readonly Guid EventId = Guid.Parse("eeeeeeee-0000-4000-8000-000000000001");
    public static readonly Guid OwnerId = Guid.Parse("cccccccc-0000-4000-8000-000000000001");

    public static DateTimeOffset At(string iso) => DateTimeOffset.Parse(iso, CultureInfo.InvariantCulture);

    public static TravelItinerary Empty() => TravelItinerary.Create(EventId, OwnerId, Now);

    public static TravelItinerary With(
        IReadOnlyList<ItineraryStopDraft> stops,
        IReadOnlyList<ItineraryLegDraft>? legs = null,
        IReadOnlyList<ItineraryPlaceDraft>? places = null,
        string? defaultTimeZoneId = null)
    {
        var itinerary = Empty();
        itinerary.Replace(defaultTimeZoneId, stops, legs ?? [], places ?? [], Now);
        return itinerary;
    }

    public static ItineraryStopDraft Stop(
        Guid? id = null,
        string name = "Stop",
        string? timeZoneId = Warsaw,
        string? arriveAt = null,
        string? departAt = null,
        int? order = null,
        StopKind kind = StopKind.City,
        double lat = 52.0,
        double lng = 21.0) => new(
            id,
            order,
            name,
            kind,
            new GeoPoint(lat, lng),
            null,
            timeZoneId,
            arriveAt is null ? null : At(arriveAt),
            departAt is null ? null : At(departAt),
            null,
            null);

    public static ItineraryLegDraft Leg(
        Guid from,
        Guid to,
        TransportMode mode = TransportMode.Bus,
        string? departAt = null,
        string? arriveAt = null,
        Guid? id = null,
        decimal? costAmount = null,
        string? currencyCode = null,
        int? distanceMeters = null,
        int? durationSeconds = null,
        string? bookingUrl = null) => new(
            id,
            from,
            to,
            mode,
            departAt is null ? null : At(departAt),
            arriveAt is null ? null : At(arriveAt),
            null,
            null,
            null,
            bookingUrl,
            costAmount,
            currencyCode,
            distanceMeters,
            durationSeconds,
            null,
            null,
            LegStatus.Planned,
            null);

    public static ItineraryPlaceDraft Place(Guid? id = null, string name = "Place", Guid? nearStopId = null, string? url = null) => new(
        id,
        name,
        new GeoPoint(41.0, 44.0),
        null,
        nearStopId,
        null,
        null,
        false,
        false,
        url,
        null);

    public static Guid Id(int number) => Guid.Parse($"{number:x8}-0000-4000-8000-000000000000");
}
