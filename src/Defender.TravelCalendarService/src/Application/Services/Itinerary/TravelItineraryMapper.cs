using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Application.DTOs.Itinerary;
using Defender.TravelCalendarService.Application.Models.Requests.Itinerary;
using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.ValueObjects;

namespace Defender.TravelCalendarService.Application.Services.Itinerary;

public static class TravelItineraryMapper
{
    public static TravelItineraryDto ToDto(TravelItinerary itinerary, ItineraryAnalysis analysis) => new(
        itinerary.Id,
        itinerary.EventId,
        itinerary.OwnerUserId,
        itinerary.Version,
        itinerary.DefaultTimeZoneId,
        itinerary.OrderedStops().Select(ToDto).ToArray(),
        itinerary.Legs.Select(ToDto).ToArray(),
        itinerary.Places.Select(ToDto).ToArray(),
        analysis.Timeline.Select(ToDto).ToArray(),
        analysis.Warnings.Select(ToDto).ToArray(),
        ToDto(analysis.Totals),
        itinerary.CreatedAtUtc,
        itinerary.UpdatedAtUtc);

    public static ItineraryValidationResultDto ToValidationResult(ItineraryAnalysis analysis) => new(
        analysis.Warnings.Select(ToDto).ToArray(),
        analysis.Timeline.Select(ToDto).ToArray(),
        ToDto(analysis.Totals));

    public static ItineraryStopDraft ToDraft(ItineraryStopInput input) => new(
        input.Id,
        input.Order,
        input.Name,
        input.Kind,
        ToGeoPoint(input.Location),
        input.Address,
        input.TimeZoneId,
        input.ArriveAt,
        input.DepartAt,
        input.Notes,
        input.HotelRef);

    public static ItineraryLegDraft ToDraft(ItineraryLegInput input) => new(
        input.Id,
        input.FromStopId,
        input.ToStopId,
        input.Mode,
        input.DepartAt,
        input.ArriveAt,
        input.Carrier,
        input.Number,
        input.BookingRef,
        input.BookingUrl,
        input.CostAmount,
        input.CurrencyCode,
        input.DistanceMeters,
        input.DurationSeconds,
        input.Geometry,
        input.RouteSource,
        input.Status,
        input.Notes);

    public static ItineraryPlaceDraft ToDraft(ItineraryPlaceInput input) => new(
        input.Id,
        input.Name,
        ToGeoPoint(input.Location),
        input.Category,
        input.NearStopId,
        input.PlannedStart,
        input.PlannedDurationMinutes,
        input.IsMustVisit,
        input.IsVisited,
        input.Url,
        input.Notes);

    private static GeoPoint ToGeoPoint(GeoPointDto dto) => new(dto.Lat, dto.Lng);

    private static GeoPointDto ToDto(GeoPoint point) => new(point.Lat, point.Lng);

    private static ItineraryStopDto ToDto(ItineraryStop stop) => new(
        stop.Id, stop.Order, stop.Name, stop.Kind, ToDto(stop.Location), stop.Address, stop.TimeZoneId,
        stop.ArriveAt, stop.DepartAt, stop.Notes, stop.HotelRef);

    private static ItineraryLegDto ToDto(ItineraryLeg leg) => new(
        leg.Id, leg.FromStopId, leg.ToStopId, leg.Mode, leg.DepartAt, leg.ArriveAt, leg.Carrier, leg.Number,
        leg.BookingRef, leg.BookingUrl, leg.CostAmount, leg.CurrencyCode, leg.DistanceMeters, leg.DurationSeconds,
        leg.Geometry, leg.RouteSource, leg.Status, leg.Notes);

    private static ItineraryPlaceDto ToDto(ItineraryPlace place) => new(
        place.Id, place.Name, ToDto(place.Location), place.Category, place.NearStopId, place.PlannedStart,
        place.PlannedDurationMinutes, place.IsMustVisit, place.IsVisited, place.Url, place.Notes);

    private static TimelineSegmentDto ToDto(TimelineSegment segment)
        => new(segment.Kind, segment.Start, segment.End, segment.StopId, segment.LegId, segment.TimeZoneId);

    private static ItineraryWarningDto ToDto(ItineraryWarning warning)
        => new(warning.Code, warning.Severity, warning.MessageKey, warning.StopIds, warning.LegIds);

    private static ItineraryTotalsDto ToDto(ItineraryTotals totals) => new(
        totals.TotalDistanceMeters,
        totals.TransitSeconds,
        totals.StaySeconds,
        totals.GapSeconds,
        totals.ByMode.Select(item => new ModeTotalDto(item.Mode, item.DistanceMeters, item.DurationSeconds, item.LegCount)).ToArray(),
        totals.CostByCurrency.Select(item => new CurrencyTotalDto(item.CurrencyCode, item.Amount)).ToArray());
}
