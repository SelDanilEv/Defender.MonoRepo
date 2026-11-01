using Defender.TravelCalendarService.Application.Common.Interfaces.Repositories;
using Defender.TravelCalendarService.Application.Common.Interfaces.Services;
using Defender.TravelCalendarService.Application.DTOs.Itinerary;
using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Application.Models.Requests.Itinerary;
using Defender.TravelCalendarService.Application.Services.Itinerary;
using Defender.TravelCalendarService.Application.Validators.Itinerary;
using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.ValueObjects;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;
using Moq;

namespace Defender.TravelCalendarService.Tests.Services.Itinerary;

internal sealed class ItineraryServiceFixture
{
    public static readonly Guid StopA = Guid.Parse("11111111-1111-4111-8111-111111111111");
    public static readonly Guid StopB = Guid.Parse("22222222-2222-4222-8222-222222222222");
    public static readonly Guid LegAB = Guid.Parse("aaaaaaa1-0000-4000-8000-000000000001");
    public static readonly Guid PlaceId = Guid.Parse("bbbbbbb1-0000-4000-8000-000000000001");

    private readonly DateTimeOffset now = new(2026, 11, 1, 12, 0, 0, TimeSpan.Zero);

    public ItineraryServiceFixture()
    {
        OwnerId = Guid.NewGuid();
        Event = TravelEvent.Scheduled(OwnerId, "Georgia", TravelEventType.OvernightTrip, new DateOnly(2026, 12, 10), new DateOnly(2026, 12, 14));
        EventRepository.Setup(item => item.GetByIdAsync(Event.Id, It.IsAny<CancellationToken>())).ReturnsAsync(() => Event);
        ItineraryRepository.Setup(item => item.GetByEventIdAsync(Event.Id, It.IsAny<CancellationToken>())).ReturnsAsync(() => Stored);
        ItineraryRepository.Setup(item => item.AddAsync(It.IsAny<TravelItinerary>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((TravelItinerary itinerary, CancellationToken _) =>
            {
                Stored = itinerary;
                return true;
            });
        ItineraryRepository.Setup(item => item.ReplaceAsync(It.IsAny<TravelItinerary>(), It.IsAny<long>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((TravelItinerary itinerary, long _, CancellationToken _) =>
            {
                Stored = itinerary;
                return true;
            });
        GeoService.Setup(item => item.PreviewAsync(It.IsAny<RoutePreviewRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RoutePreviewResponse(RouteSource.FossgisOsrm, 1234, 600, "geometry", false, null));
    }

    public Guid OwnerId { get; }
    public TravelEvent Event { get; set; }
    public TravelItinerary? Stored { get; set; }
    public Mock<ITravelEventRepository> EventRepository { get; } = new();
    public Mock<ITravelItineraryRepository> ItineraryRepository { get; } = new();
    public Mock<IGeoRouteService> GeoService { get; } = new();

    public TravelItineraryService CreateService()
    {
        var provider = new ServiceCollection()
            .AddValidatorsFromAssemblyContaining<TravelItineraryService>()
            .BuildServiceProvider();
        return new TravelItineraryService(
            ItineraryRepository.Object,
            EventRepository.Object,
            GeoService.Object,
            new ItineraryRequestValidator(provider),
            new FixedTimeProvider(now));
    }

    public Guid AddParticipant(TravelParticipantStatus status)
    {
        var userId = Guid.NewGuid();
        Event.Participants.Add(new TravelParticipant { UserId = userId, DisplayName = "Guest", Status = status });
        return userId;
    }

    public async Task<TravelItineraryDto> SeedAsync()
    {
        var service = CreateService();
        return await service.ReplaceAsync(OwnerId, Event.Id, ReplaceRequest(0), CancellationToken.None);
    }

    public static ReplaceItineraryRequest ReplaceRequest(long expectedVersion, RouteSource? routeSource = null, string? geometry = null) => new(
        expectedVersion,
        "Europe/Warsaw",
        [StopInput(StopA, "Home", 52.2297, 21.0122), StopInput(StopB, "Airport", 52.1657, 20.9671)],
        [LegInput(LegAB, StopA, StopB, routeSource, geometry)],
        [PlaceInput(PlaceId, StopB)]);

    public static ItineraryStopInput StopInput(Guid? id, string name, double lat = 52.0, double lng = 21.0) => new(
        id, null, name, StopKind.City, new GeoPointDto(lat, lng), null, "Europe/Warsaw",
        new DateTimeOffset(2026, 12, 10, 5, 0, 0, TimeSpan.FromHours(1)), new DateTimeOffset(2026, 12, 10, 6, 0, 0, TimeSpan.FromHours(1)), null, null);

    public static ItineraryLegInput LegInput(Guid? id, Guid from, Guid to, RouteSource? routeSource = null, string? geometry = null) => new(
        id, from, to, TransportMode.Taxi, null, null, null, null, null, null, null, null, null, null, geometry, routeSource, LegStatus.Planned, null);

    public static ItineraryPlaceInput PlaceInput(Guid? id, Guid? nearStopId = null) => new(
        id, "Place", new GeoPointDto(41.0, 44.0), null, nearStopId, null, null, false, false, null, null);

    private sealed class FixedTimeProvider(DateTimeOffset utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => utcNow;
    }
}
