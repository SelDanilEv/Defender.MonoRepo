using System.Text;
using Defender.TravelCalendarService.Application.Geo;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public static class Polyline6
{
    public const int DefaultPrecision = 6;

    public static string Encode(IEnumerable<GeoPointDto> points, int precision = DefaultPrecision)
    {
        var factor = Math.Pow(10, precision);
        var builder = new StringBuilder();
        long previousLat = 0;
        long previousLng = 0;
        foreach (var point in points)
        {
            var lat = (long)Math.Round(point.Lat * factor, MidpointRounding.AwayFromZero);
            var lng = (long)Math.Round(point.Lng * factor, MidpointRounding.AwayFromZero);
            AppendValue(builder, lat - previousLat);
            AppendValue(builder, lng - previousLng);
            previousLat = lat;
            previousLng = lng;
        }

        return builder.ToString();
    }

    public static IReadOnlyList<GeoPointDto> Decode(string encoded, int precision = DefaultPrecision)
    {
        var factor = Math.Pow(10, precision);
        var points = new List<GeoPointDto>();
        var index = 0;
        long lat = 0;
        long lng = 0;
        while (index < encoded.Length)
        {
            lat += ReadValue(encoded, ref index);
            lng += ReadValue(encoded, ref index);
            points.Add(new GeoPointDto(lat / factor, lng / factor));
        }

        return points;
    }

    private static void AppendValue(StringBuilder builder, long delta)
    {
        var value = delta < 0 ? ~(delta << 1) : delta << 1;
        while (value >= 0x20)
        {
            builder.Append((char)((0x20 | (value & 0x1f)) + 63));
            value >>= 5;
        }

        builder.Append((char)(value + 63));
    }

    private static long ReadValue(string encoded, ref int index)
    {
        long result = 0;
        var shift = 0;
        int chunk;
        do
        {
            if (index >= encoded.Length) throw new FormatException("Truncated polyline.");
            chunk = encoded[index++] - 63;
            result |= (long)(chunk & 0x1f) << shift;
            shift += 5;
        } while (chunk >= 0x20);

        return (result & 1) != 0 ? ~(result >> 1) : result >> 1;
    }
}
