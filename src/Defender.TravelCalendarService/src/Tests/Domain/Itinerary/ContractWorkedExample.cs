using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.ValueObjects;
using static Defender.TravelCalendarService.Tests.Domain.Itinerary.ItineraryTestData;

namespace Defender.TravelCalendarService.Tests.Domain.Itinerary;

// Mirrors section 13 of docs/travel-planner-contract.md.
internal static class ContractWorkedExample
{
    public static readonly Guid Home = Guid.Parse("11111111-1111-4111-8111-111111111111");
    public static readonly Guid Waw = Guid.Parse("22222222-2222-4222-8222-222222222222");
    public static readonly Guid Kut = Guid.Parse("33333333-3333-4333-8333-333333333333");
    public static readonly Guid Hotel = Guid.Parse("44444444-4444-4444-8444-444444444444");
    public static readonly Guid TaxiLeg = Guid.Parse("aaaaaaa1-0000-4000-8000-000000000001");
    public static readonly Guid FlightLeg = Guid.Parse("aaaaaaa2-0000-4000-8000-000000000002");
    public static readonly Guid TransferLeg = Guid.Parse("aaaaaaa3-0000-4000-8000-000000000003");

    public static readonly DateOnly EventStart = new(2026, 12, 10);
    public static readonly DateOnly EventEnd = new(2026, 12, 14);

    public static IReadOnlyList<ItineraryStopDraft> Stops() =>
    [
        new(Home, 0, "Home, Warsaw", StopKind.Home, new GeoPoint(52.2297, 21.0122), "Warsaw, Poland",
            Warsaw, null, At("2026-12-10T05:00:00+01:00"), null, null),
        new(Waw, 1, "Warsaw Chopin Airport (WAW)", StopKind.Airport, new GeoPoint(52.1657, 20.9671), "Zwirki i Wigury 1, Warsaw",
            Warsaw, At("2026-12-10T05:35:00+01:00"), At("2026-12-10T07:55:00+01:00"), "Terminal A", null),
        new(Kut, 2, "Kutaisi International Airport (KUT)", StopKind.Airport, new GeoPoint(42.1767, 42.4826), "Kutaisi, Georgia",
            Tbilisi, At("2026-12-10T14:40:00+04:00"), At("2026-12-10T15:30:00+04:00"), null, null),
        new(Hotel, 3, "Hotel in Tbilisi", StopKind.Hotel, new GeoPoint(41.6938, 44.8015), "Old Tbilisi, Georgia",
            Tbilisi, At("2026-12-10T19:30:00+04:00"), At("2026-12-14T11:00:00+04:00"), "Check-in after 14:00", "BKG-EXAMPLE-001"),
    ];

    public static IReadOnlyList<ItineraryLegDraft> Legs() =>
    [
        new(TaxiLeg, Home, Waw, TransportMode.Taxi, At("2026-12-10T05:00:00+01:00"), At("2026-12-10T05:35:00+01:00"),
            null, null, null, null, 80m, "PLN", null, null, null, null, LegStatus.Planned, null),
        new(FlightLeg, Waw, Kut, TransportMode.Flight, At("2026-12-10T07:55:00+01:00"), At("2026-12-10T14:40:00+04:00"),
            "Wizz Air", "W6 0000", "ABC123", "https://example.com/booking/ABC123", 249.90m, "PLN", null, null, null, RouteSource.GreatCircle, LegStatus.Booked, null),
        new(TransferLeg, Kut, Hotel, TransportMode.Transfer, At("2026-12-10T15:30:00+04:00"), At("2026-12-10T19:30:00+04:00"),
            "Georgian Bus", null, null, null, 60m, "GEL", null, null, null, null, LegStatus.Idea, "Minibus or private transfer, about 4 h"),
    ];

    public static IReadOnlyList<ItineraryPlaceDraft> Places() =>
    [
        new(Guid.Parse("bbbbbbb1-0000-4000-8000-000000000001"), "Narikala Fortress", new GeoPoint(41.6878, 44.8083), "sight", Hotel,
            At("2026-12-11T10:00:00+04:00"), 120, true, false, "https://example.com/narikala", null),
        new(Guid.Parse("bbbbbbb2-0000-4000-8000-000000000002"), "Rustaveli Avenue", new GeoPoint(41.6975, 44.7990), "walk", Hotel,
            null, 90, false, false, null, "Evening stroll"),
    ];

    public static TravelItinerary Build()
    {
        var itinerary = Empty();
        itinerary.Replace(Warsaw, Stops(), Legs(), Places(), Now);
        return itinerary;
    }
}
