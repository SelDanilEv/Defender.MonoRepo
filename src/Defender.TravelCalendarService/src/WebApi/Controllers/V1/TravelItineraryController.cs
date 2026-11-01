using Defender.Common.Attributes;
using Defender.Common.Consts;
using Defender.Common.Interfaces;
using Defender.TravelCalendarService.Application.Common.Interfaces.Services;
using Defender.TravelCalendarService.Application.DTOs.Itinerary;
using Defender.TravelCalendarService.Application.Models.Requests.Itinerary;
using Microsoft.AspNetCore.Mvc;

namespace Defender.TravelCalendarService.WebApi.Controllers.V1;

[ApiController]
[Route("api/V1/travel-calendar/events/{eventId:guid}/itinerary")]
[Auth(Roles.User)]
public class TravelItineraryController(ICurrentAccountAccessor account, ITravelItineraryService service) : ControllerBase
{
    private Guid UserId => account.GetAccountId();

    [HttpGet]
    public Task<TravelItineraryDto> Get(Guid eventId, CancellationToken ct)
        => service.GetAsync(UserId, eventId, ct);

    [HttpPut]
    public Task<TravelItineraryDto> Replace(Guid eventId, ReplaceItineraryRequest request, CancellationToken ct)
        => service.ReplaceAsync(UserId, eventId, request, ct);

    [HttpPost("validate")]
    public Task<ItineraryValidationResultDto> Validate(Guid eventId, ValidateItineraryRequest request, CancellationToken ct)
        => service.ValidateAsync(UserId, eventId, request, ct);

    [HttpPost("stops")]
    public async Task<ActionResult<TravelItineraryDto>> CreateStop(Guid eventId, UpsertStopRequest request, CancellationToken ct)
        => StatusCode(StatusCodes.Status201Created, await service.CreateStopAsync(UserId, eventId, request, ct));

    [HttpPut("stops/{stopId:guid}")]
    public Task<TravelItineraryDto> UpdateStop(Guid eventId, Guid stopId, UpsertStopRequest request, CancellationToken ct)
        => service.UpdateStopAsync(UserId, eventId, stopId, request, ct);

    [HttpDelete("stops/{stopId:guid}")]
    public Task<TravelItineraryDto> DeleteStop(Guid eventId, Guid stopId, DeleteItineraryItemRequest request, CancellationToken ct, [FromQuery] bool cascade = false)
        => service.DeleteStopAsync(UserId, eventId, stopId, cascade, request, ct);

    [HttpPost("stops/reorder")]
    public Task<TravelItineraryDto> ReorderStops(Guid eventId, ReorderStopsRequest request, CancellationToken ct)
        => service.ReorderStopsAsync(UserId, eventId, request, ct);

    [HttpPost("legs")]
    public async Task<ActionResult<TravelItineraryDto>> CreateLeg(Guid eventId, UpsertLegRequest request, CancellationToken ct)
        => StatusCode(StatusCodes.Status201Created, await service.CreateLegAsync(UserId, eventId, request, ct));

    [HttpPut("legs/{legId:guid}")]
    public Task<TravelItineraryDto> UpdateLeg(Guid eventId, Guid legId, UpsertLegRequest request, CancellationToken ct)
        => service.UpdateLegAsync(UserId, eventId, legId, request, ct);

    [HttpDelete("legs/{legId:guid}")]
    public Task<TravelItineraryDto> DeleteLeg(Guid eventId, Guid legId, DeleteItineraryItemRequest request, CancellationToken ct)
        => service.DeleteLegAsync(UserId, eventId, legId, request, ct);

    [HttpPost("legs/{legId:guid}/route")]
    public Task<TravelItineraryDto> ComputeLegRoute(Guid eventId, Guid legId, ComputeLegRouteRequest request, CancellationToken ct)
        => service.ComputeLegRouteAsync(UserId, eventId, legId, request, ct);

    [HttpPost("places")]
    public async Task<ActionResult<TravelItineraryDto>> CreatePlace(Guid eventId, UpsertPlaceRequest request, CancellationToken ct)
        => StatusCode(StatusCodes.Status201Created, await service.CreatePlaceAsync(UserId, eventId, request, ct));

    [HttpPut("places/{placeId:guid}")]
    public Task<TravelItineraryDto> UpdatePlace(Guid eventId, Guid placeId, UpsertPlaceRequest request, CancellationToken ct)
        => service.UpdatePlaceAsync(UserId, eventId, placeId, request, ct);

    [HttpDelete("places/{placeId:guid}")]
    public Task<TravelItineraryDto> DeletePlace(Guid eventId, Guid placeId, DeleteItineraryItemRequest request, CancellationToken ct)
        => service.DeletePlaceAsync(UserId, eventId, placeId, request, ct);
}
