using Defender.TravelCalendarService.Application.DTOs.Itinerary;
using Defender.TravelCalendarService.Application.Models.Requests.Itinerary;

namespace Defender.TravelCalendarService.Application.Common.Interfaces.Services;

public interface ITravelItineraryService
{
    Task<TravelItineraryDto> GetAsync(Guid userId, Guid eventId, CancellationToken cancellationToken);
    Task<TravelItineraryDto> ReplaceAsync(Guid userId, Guid eventId, ReplaceItineraryRequest request, CancellationToken cancellationToken);
    Task<ItineraryValidationResultDto> ValidateAsync(Guid userId, Guid eventId, ValidateItineraryRequest request, CancellationToken cancellationToken);
    Task<TravelItineraryDto> CreateStopAsync(Guid userId, Guid eventId, UpsertStopRequest request, CancellationToken cancellationToken);
    Task<TravelItineraryDto> UpdateStopAsync(Guid userId, Guid eventId, Guid stopId, UpsertStopRequest request, CancellationToken cancellationToken);
    Task<TravelItineraryDto> DeleteStopAsync(Guid userId, Guid eventId, Guid stopId, bool cascade, DeleteItineraryItemRequest request, CancellationToken cancellationToken);
    Task<TravelItineraryDto> ReorderStopsAsync(Guid userId, Guid eventId, ReorderStopsRequest request, CancellationToken cancellationToken);
    Task<TravelItineraryDto> CreateLegAsync(Guid userId, Guid eventId, UpsertLegRequest request, CancellationToken cancellationToken);
    Task<TravelItineraryDto> UpdateLegAsync(Guid userId, Guid eventId, Guid legId, UpsertLegRequest request, CancellationToken cancellationToken);
    Task<TravelItineraryDto> DeleteLegAsync(Guid userId, Guid eventId, Guid legId, DeleteItineraryItemRequest request, CancellationToken cancellationToken);
    Task<TravelItineraryDto> ComputeLegRouteAsync(Guid userId, Guid eventId, Guid legId, ComputeLegRouteRequest request, CancellationToken cancellationToken);
    Task<TravelItineraryDto> CreatePlaceAsync(Guid userId, Guid eventId, UpsertPlaceRequest request, CancellationToken cancellationToken);
    Task<TravelItineraryDto> UpdatePlaceAsync(Guid userId, Guid eventId, Guid placeId, UpsertPlaceRequest request, CancellationToken cancellationToken);
    Task<TravelItineraryDto> DeletePlaceAsync(Guid userId, Guid eventId, Guid placeId, DeleteItineraryItemRequest request, CancellationToken cancellationToken);
}
