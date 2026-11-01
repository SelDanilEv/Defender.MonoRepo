using Defender.TravelCalendarService.Domain.Entities;

namespace Defender.TravelCalendarService.Application.Common.Interfaces.Repositories;

public interface ITravelItineraryRepository
{
    Task<TravelItinerary?> GetByEventIdAsync(Guid eventId, CancellationToken cancellationToken);

    /// <returns>False when an itinerary for the event already exists.</returns>
    Task<bool> AddAsync(TravelItinerary itinerary, CancellationToken cancellationToken);

    /// <returns>False when the stored version differs from <paramref name="expectedVersion"/>.</returns>
    Task<bool> ReplaceAsync(TravelItinerary itinerary, long expectedVersion, CancellationToken cancellationToken);
}
