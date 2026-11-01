using Defender.TravelCalendarService.Application.Common.Interfaces.Repositories;
using Defender.TravelCalendarService.Application.Common.Interfaces.Services;
using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Application.DTOs.Itinerary;
using Defender.TravelCalendarService.Application.Models.Requests.Itinerary;
using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.Exceptions;
using Defender.TravelCalendarService.Domain.ValueObjects;

namespace Defender.TravelCalendarService.Application.Services.Itinerary;

public class TravelItineraryService(
    ITravelItineraryRepository itineraryRepository,
    ITravelEventRepository eventRepository,
    IGeoRouteService geoRouteService,
    ItineraryRequestValidator requestValidator,
    TimeProvider timeProvider) : ITravelItineraryService
{
    public async Task<TravelItineraryDto> GetAsync(Guid userId, Guid eventId, CancellationToken cancellationToken)
    {
        var travelEvent = await RequireEventAsync(userId, eventId, requireOwner: false, cancellationToken);
        var itinerary = await itineraryRepository.GetByEventIdAsync(eventId, cancellationToken)
            ?? TravelItinerary.Create(eventId, travelEvent.OwnerUserId, Now);
        return ToDto(itinerary, travelEvent);
    }

    public Task<TravelItineraryDto> ReplaceAsync(Guid userId, Guid eventId, ReplaceItineraryRequest request, CancellationToken cancellationToken)
        => MutateAsync(userId, eventId, request.ExpectedVersion, request, async itinerary =>
        {
            var legs = await RouteUnroutedLegsAsync(request, cancellationToken);
            itinerary.Replace(
                request.DefaultTimeZoneId,
                request.Stops.Select(TravelItineraryMapper.ToDraft).ToArray(),
                legs,
                request.Places.Select(TravelItineraryMapper.ToDraft).ToArray(),
                Now);
        }, cancellationToken);

    public async Task<ItineraryValidationResultDto> ValidateAsync(Guid userId, Guid eventId, ValidateItineraryRequest request, CancellationToken cancellationToken)
    {
        var travelEvent = await RequireEventAsync(userId, eventId, requireOwner: false, cancellationToken);
        requestValidator.EnsureValid(request);
        var scratch = TravelItinerary.Create(eventId, travelEvent.OwnerUserId, Now);
        scratch.Replace(
            null,
            request.Stops.Select(TravelItineraryMapper.ToDraft).ToArray(),
            request.Legs.Select(TravelItineraryMapper.ToDraft).ToArray(),
            request.Places.Select(TravelItineraryMapper.ToDraft).ToArray(),
            Now);
        return TravelItineraryMapper.ToValidationResult(scratch.Analyze(travelEvent.StartDate, travelEvent.EndDate));
    }

    public Task<TravelItineraryDto> CreateStopAsync(Guid userId, Guid eventId, UpsertStopRequest request, CancellationToken cancellationToken)
        => MutateAsync(userId, eventId, request.ExpectedVersion, request, itinerary =>
        {
            EnsureNewId(request.Stop.Id, itinerary.Stops.Select(item => item.Id));
            itinerary.UpsertStop(TravelItineraryMapper.ToDraft(request.Stop), Now);
        }, cancellationToken);

    public Task<TravelItineraryDto> UpdateStopAsync(Guid userId, Guid eventId, Guid stopId, UpsertStopRequest request, CancellationToken cancellationToken)
        => MutateAsync(userId, eventId, request.ExpectedVersion, request, itinerary =>
        {
            EnsureExists(itinerary.Stops.Select(item => item.Id), stopId, "Stop");
            itinerary.UpsertStop(TravelItineraryMapper.ToDraft(request.Stop) with { Id = stopId }, Now);
        }, cancellationToken);

    public Task<TravelItineraryDto> DeleteStopAsync(Guid userId, Guid eventId, Guid stopId, bool cascade, DeleteItineraryItemRequest request, CancellationToken cancellationToken)
        => MutateAsync(userId, eventId, request.ExpectedVersion, request, itinerary => itinerary.RemoveStop(stopId, cascade, Now), cancellationToken);

    public Task<TravelItineraryDto> ReorderStopsAsync(Guid userId, Guid eventId, ReorderStopsRequest request, CancellationToken cancellationToken)
        => MutateAsync(userId, eventId, request.ExpectedVersion, request, itinerary => itinerary.ReorderStops(request.StopIds, Now), cancellationToken);

    public Task<TravelItineraryDto> CreateLegAsync(Guid userId, Guid eventId, UpsertLegRequest request, CancellationToken cancellationToken)
        => MutateAsync(userId, eventId, request.ExpectedVersion, request, itinerary =>
        {
            EnsureNewId(request.Leg.Id, itinerary.Legs.Select(item => item.Id));
            itinerary.UpsertLeg(TravelItineraryMapper.ToDraft(request.Leg), Now);
        }, cancellationToken);

    public Task<TravelItineraryDto> UpdateLegAsync(Guid userId, Guid eventId, Guid legId, UpsertLegRequest request, CancellationToken cancellationToken)
        => MutateAsync(userId, eventId, request.ExpectedVersion, request, itinerary =>
        {
            EnsureExists(itinerary.Legs.Select(item => item.Id), legId, "Leg");
            itinerary.UpsertLeg(TravelItineraryMapper.ToDraft(request.Leg) with { Id = legId }, Now);
        }, cancellationToken);

    public Task<TravelItineraryDto> DeleteLegAsync(Guid userId, Guid eventId, Guid legId, DeleteItineraryItemRequest request, CancellationToken cancellationToken)
        => MutateAsync(userId, eventId, request.ExpectedVersion, request, itinerary => itinerary.RemoveLeg(legId, Now), cancellationToken);

    public Task<TravelItineraryDto> ComputeLegRouteAsync(Guid userId, Guid eventId, Guid legId, ComputeLegRouteRequest request, CancellationToken cancellationToken)
        => MutateAsync(userId, eventId, request.ExpectedVersion, request, async itinerary =>
        {
            var leg = itinerary.Legs.FirstOrDefault(item => item.Id == legId)
                ?? throw new TravelCalendarNotFoundException("Leg was not found in the itinerary.");
            var from = itinerary.Stops.First(item => item.Id == leg.FromStopId).Location;
            var to = itinerary.Stops.First(item => item.Id == leg.ToStopId).Location;
            var route = await geoRouteService.PreviewAsync(
                new RoutePreviewRequest(leg.Mode, [new GeoPointDto(from.Lat, from.Lng), new GeoPointDto(to.Lat, to.Lng)], leg.DepartAt),
                cancellationToken);
            itinerary.SetLegRoute(legId, route.Geometry, route.DistanceMeters, route.DurationSeconds, route.RouteSource, Now);
        }, cancellationToken);

    public Task<TravelItineraryDto> CreatePlaceAsync(Guid userId, Guid eventId, UpsertPlaceRequest request, CancellationToken cancellationToken)
        => MutateAsync(userId, eventId, request.ExpectedVersion, request, itinerary =>
        {
            EnsureNewId(request.Place.Id, itinerary.Places.Select(item => item.Id));
            itinerary.UpsertPlace(TravelItineraryMapper.ToDraft(request.Place), Now);
        }, cancellationToken);

    public Task<TravelItineraryDto> UpdatePlaceAsync(Guid userId, Guid eventId, Guid placeId, UpsertPlaceRequest request, CancellationToken cancellationToken)
        => MutateAsync(userId, eventId, request.ExpectedVersion, request, itinerary =>
        {
            EnsureExists(itinerary.Places.Select(item => item.Id), placeId, "Place");
            itinerary.UpsertPlace(TravelItineraryMapper.ToDraft(request.Place) with { Id = placeId }, Now);
        }, cancellationToken);

    public Task<TravelItineraryDto> DeletePlaceAsync(Guid userId, Guid eventId, Guid placeId, DeleteItineraryItemRequest request, CancellationToken cancellationToken)
        => MutateAsync(userId, eventId, request.ExpectedVersion, request, itinerary => itinerary.RemovePlace(placeId, Now), cancellationToken);

    private DateTimeOffset Now => timeProvider.GetUtcNow();

    private Task<TravelItineraryDto> MutateAsync<TRequest>(
        Guid userId,
        Guid eventId,
        long expectedVersion,
        TRequest request,
        Action<TravelItinerary> mutation,
        CancellationToken cancellationToken)
        => MutateAsync(userId, eventId, expectedVersion, request, itinerary =>
        {
            mutation(itinerary);
            return Task.CompletedTask;
        }, cancellationToken);

    private async Task<TravelItineraryDto> MutateAsync<TRequest>(
        Guid userId,
        Guid eventId,
        long expectedVersion,
        TRequest request,
        Func<TravelItinerary, Task> mutation,
        CancellationToken cancellationToken)
    {
        var travelEvent = await RequireEventAsync(userId, eventId, requireOwner: true, cancellationToken);
        requestValidator.EnsureValid(request);
        var existing = await itineraryRepository.GetByEventIdAsync(eventId, cancellationToken);
        var currentVersion = existing?.Version ?? 0;
        if (currentVersion != expectedVersion)
        {
            throw new TravelItineraryVersionConflictException(currentVersion);
        }

        var itinerary = existing ?? TravelItinerary.Create(eventId, travelEvent.OwnerUserId, Now);
        await mutation(itinerary);

        var saved = existing is null
            ? await itineraryRepository.AddAsync(itinerary, cancellationToken)
            : await itineraryRepository.ReplaceAsync(itinerary, expectedVersion, cancellationToken);
        if (!saved)
        {
            var latest = await itineraryRepository.GetByEventIdAsync(eventId, cancellationToken);
            throw new TravelItineraryVersionConflictException(latest?.Version ?? 0);
        }

        return ToDto(itinerary, travelEvent);
    }

    private async Task<TravelEvent> RequireEventAsync(Guid userId, Guid eventId, bool requireOwner, CancellationToken cancellationToken)
    {
        var travelEvent = await eventRepository.GetByIdAsync(eventId, cancellationToken);
        var hasAccess = travelEvent is not null && (requireOwner ? travelEvent.CanEdit(userId) : CanRead(travelEvent, userId));
        return hasAccess ? travelEvent! : throw new TravelCalendarNotFoundException("Itinerary was not found.");
    }

    private static bool CanRead(TravelEvent travelEvent, Guid userId)
        => travelEvent.OwnerUserId == userId
            || travelEvent.Participants.Any(item => item.UserId == userId && item.Status == TravelParticipantStatus.Accepted);

    private async Task<IReadOnlyList<ItineraryLegDraft>> RouteUnroutedLegsAsync(ReplaceItineraryRequest request, CancellationToken cancellationToken)
    {
        var locations = request.Stops
            .Where(item => item.Id.HasValue)
            .GroupBy(item => item.Id!.Value)
            .ToDictionary(group => group.Key, group => group.First().Location);
        var drafts = new List<ItineraryLegDraft>(request.Legs.Count);
        foreach (var input in request.Legs)
        {
            var draft = TravelItineraryMapper.ToDraft(input);
            var needsRoute = string.IsNullOrWhiteSpace(input.Geometry) && input.RouteSource is not Domain.Enums.RouteSource.Manual;
            if (needsRoute && locations.TryGetValue(input.FromStopId, out var from) && locations.TryGetValue(input.ToStopId, out var to))
            {
                var route = await TryRouteAsync(input.Mode, new GeoPoint(from.Lat, from.Lng), new GeoPoint(to.Lat, to.Lng), input.DepartAt, cancellationToken);
                draft = route is not null
                    ? draft with
                    {
                        Geometry = route.Geometry,
                        DistanceMeters = input.DistanceMeters ?? route.DistanceMeters,
                        DurationSeconds = input.DurationSeconds ?? route.DurationSeconds,
                        RouteSource = route.RouteSource,
                    }
                    : draft with { RouteSource = Domain.Enums.RouteSource.Straight };
            }

            drafts.Add(draft);
        }

        return drafts;
    }

    private async Task<RoutePreviewResponse?> TryRouteAsync(Domain.Enums.TransportMode mode, GeoPoint from, GeoPoint to, DateTimeOffset? departAt, CancellationToken cancellationToken)
    {
        try
        {
            return await geoRouteService.PreviewAsync(
                new RoutePreviewRequest(mode, [new GeoPointDto(from.Lat, from.Lng), new GeoPointDto(to.Lat, to.Lng)], departAt),
                cancellationToken);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            return null;
        }
    }

    private static void EnsureNewId(Guid? id, IEnumerable<Guid> existingIds)
    {
        if (id.HasValue && existingIds.Contains(id.Value))
        {
            throw new TravelCalendarValidationException(TravelItineraryErrorCodes.DuplicateId, "An item with this id already exists. Use PUT to update it.");
        }
    }

    private static void EnsureExists(IEnumerable<Guid> existingIds, Guid id, string itemName)
    {
        if (!existingIds.Contains(id))
        {
            throw new TravelCalendarNotFoundException($"{itemName} was not found in the itinerary.");
        }
    }

    private static TravelItineraryDto ToDto(TravelItinerary itinerary, TravelEvent travelEvent)
        => TravelItineraryMapper.ToDto(itinerary, itinerary.Analyze(travelEvent.StartDate, travelEvent.EndDate));
}
