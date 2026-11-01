using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Domain.Enums;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public static class OsmKindMapper
{
    public static StopKind Map(string? key, string? value) => (key, value) switch
    {
        ("aeroway", "aerodrome") => StopKind.Airport,
        ("railway", "station" or "halt") => StopKind.Station,
        ("amenity", "ferry_terminal") => StopKind.Port,
        ("harbour", _) or (_, "harbour") => StopKind.Port,
        ("tourism", "hotel" or "hostel" or "guest_house" or "apartment") => StopKind.Hotel,
        ("place", "city" or "town" or "village") => StopKind.City,
        ("tourism" or "historic" or "leisure" or "amenity", _) => StopKind.Place,
        _ => StopKind.Other
    };
}

internal static class GeoResultFactory
{
    public static GeoSearchResultDto Create(string? name, string? country, string? city, string? street, string? houseNumber, string? key, string? value, double lat, double lng, string source)
    {
        var streetLine = string.Join(" ", new[] { street, houseNumber }.Where(part => !string.IsNullOrWhiteSpace(part)));
        var displayName = FirstNonEmpty(name, streetLine, city, country) ?? $"{GeoHttp.Number(lat)}, {GeoHttp.Number(lng)}";
        var label = string.Join(", ", new[] { displayName, streetLine, city, country }.Where(part => !string.IsNullOrWhiteSpace(part)).Distinct());
        var kind = string.IsNullOrEmpty(key) ? null : string.IsNullOrEmpty(value) ? key : $"{key}:{value}";
        return new GeoSearchResultDto(displayName, label, new GeoPointDto(lat, lng), country, city, street, houseNumber, kind, OsmKindMapper.Map(key, value), null, source);
    }

    private static string? FirstNonEmpty(params string?[] values) => values.FirstOrDefault(value => !string.IsNullOrWhiteSpace(value));
}
