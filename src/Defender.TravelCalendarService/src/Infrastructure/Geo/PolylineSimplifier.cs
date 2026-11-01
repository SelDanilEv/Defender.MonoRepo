using Defender.TravelCalendarService.Application.Geo;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public static class PolylineSimplifier
{
    public const int MaxPoints = 2000;
    private const double InitialToleranceMeters = 5;

    public static IReadOnlyList<GeoPointDto> Simplify(IReadOnlyList<GeoPointDto> points, int maxPoints = MaxPoints)
    {
        if (points.Count <= maxPoints) return points;
        var tolerance = InitialToleranceMeters;
        while (true)
        {
            var simplified = DouglasPeucker(points, tolerance);
            if (simplified.Count <= maxPoints) return simplified;
            tolerance *= 2;
        }
    }

    public static IReadOnlyList<GeoPointDto> DouglasPeucker(IReadOnlyList<GeoPointDto> points, double toleranceMeters)
    {
        if (points.Count < 3) return points;
        var referenceLat = points[0].Lat;
        var projected = points.Select(point => Project(point, referenceLat)).ToArray();
        var keep = new bool[points.Count];
        keep[0] = true;
        keep[^1] = true;
        var stack = new Stack<(int Start, int End)>();
        stack.Push((0, points.Count - 1));
        while (stack.Count > 0)
        {
            var (start, end) = stack.Pop();
            var maxDistance = 0.0;
            var maxIndex = -1;
            for (var i = start + 1; i < end; i++)
            {
                var distance = DistanceToSegment(projected[i], projected[start], projected[end]);
                if (distance <= maxDistance) continue;
                maxDistance = distance;
                maxIndex = i;
            }

            if (maxIndex < 0 || maxDistance <= toleranceMeters) continue;
            keep[maxIndex] = true;
            stack.Push((start, maxIndex));
            stack.Push((maxIndex, end));
        }

        return points.Where((_, index) => keep[index]).ToList();
    }

    private static (double X, double Y) Project(GeoPointDto point, double referenceLat)
    {
        var metersPerDegree = GeoMath.EarthRadiusMeters * Math.PI / 180;
        return (point.Lng * metersPerDegree * Math.Cos(GeoMath.ToRadians(referenceLat)), point.Lat * metersPerDegree);
    }

    private static double DistanceToSegment((double X, double Y) p, (double X, double Y) a, (double X, double Y) b)
    {
        var dx = b.X - a.X;
        var dy = b.Y - a.Y;
        var lengthSquared = dx * dx + dy * dy;
        var t = lengthSquared == 0 ? 0 : Math.Clamp(((p.X - a.X) * dx + (p.Y - a.Y) * dy) / lengthSquared, 0, 1);
        var cx = a.X + t * dx;
        var cy = a.Y + t * dy;
        return Math.Sqrt((p.X - cx) * (p.X - cx) + (p.Y - cy) * (p.Y - cy));
    }
}
