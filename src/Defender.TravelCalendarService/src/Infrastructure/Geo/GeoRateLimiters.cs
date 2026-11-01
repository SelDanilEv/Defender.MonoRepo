namespace Defender.TravelCalendarService.Infrastructure.Geo;

public interface IGeoClock
{
    DateTimeOffset UtcNow { get; }
    Task DelayAsync(TimeSpan delay, CancellationToken ct);
}

public sealed class SystemGeoClock : IGeoClock
{
    public DateTimeOffset UtcNow => DateTimeOffset.UtcNow;
    public Task DelayAsync(TimeSpan delay, CancellationToken ct) => Task.Delay(delay, ct);
}

public sealed class ProviderRateLimiter(IGeoClock clock, TimeSpan interval)
{
    private readonly SemaphoreSlim gate = new(1, 1);
    private DateTimeOffset nextAllowed = DateTimeOffset.MinValue;

    public async Task WaitAsync(CancellationToken ct)
    {
        await gate.WaitAsync(ct);
        try
        {
            var now = clock.UtcNow;
            if (now < nextAllowed)
            {
                await clock.DelayAsync(nextAllowed - now, ct);
                now = clock.UtcNow;
            }

            nextAllowed = now + interval;
        }
        finally
        {
            gate.Release();
        }
    }
}

public sealed class GeoRateLimiters(IGeoClock clock)
{
    private static readonly TimeSpan OneRequestPerSecond = TimeSpan.FromSeconds(1);

    public ProviderRateLimiter Nominatim { get; } = new(clock, OneRequestPerSecond);
    public ProviderRateLimiter Fossgis { get; } = new(clock, OneRequestPerSecond);
    public ProviderRateLimiter Transitous { get; } = new(clock, OneRequestPerSecond);
}
