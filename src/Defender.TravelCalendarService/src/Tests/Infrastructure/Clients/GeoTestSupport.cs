using System.Linq.Expressions;
using Defender.DistributedCache;
using Defender.TravelCalendarService.Infrastructure.Geo;
using Microsoft.Extensions.Options;

namespace Defender.TravelCalendarService.Tests.Infrastructure.Clients;

public sealed class FakeGeoClock : IGeoClock
{
    public DateTimeOffset UtcNow { get; set; } = new(2026, 12, 10, 12, 0, 0, TimeSpan.Zero);
    public List<TimeSpan> Delays { get; } = [];

    public Task DelayAsync(TimeSpan delay, CancellationToken ct)
    {
        Delays.Add(delay);
        UtcNow += delay;
        return Task.CompletedTask;
    }
}

public sealed class InMemoryDistributedCache : IDistributedCache
{
    public Dictionary<string, object> Store { get; } = [];
    public List<(string Key, TimeSpan? Ttl)> Writes { get; } = [];

    public Task Add<T>(Func<T, string> idProvider, T value, TimeSpan? ttl = null)
    {
        var key = idProvider(value);
        Store[key] = value!;
        Writes.Add((key, ttl));
        return Task.CompletedTask;
    }

    public async Task<T?> Get<T>(string key, Func<Task<T>>? fetchValue = null, TimeSpan? ttl = null)
    {
        if (Store.TryGetValue(key, out var existing)) return (T)existing;
        if (fetchValue is null) return default;
        var value = await fetchValue();
        if (value is not null) await Add(_ => key, value, ttl);
        return value;
    }

    public Task<T?> Get<T>(List<Expression<Func<T, bool>>> expressions, Func<T, string>? idProvider = null, Func<Task<T>>? fetchValue = null, TimeSpan? ttl = null) => throw new NotSupportedException();

    public Task Invalidate(string key) => Task.FromResult(Store.Remove(key));

    public Task Invalidate<T>(List<Expression<Func<T, bool>>> expressions) => throw new NotSupportedException();
}

public sealed class InMemoryTransitousQuotaStore(int initialReservations = 0) : ITransitousQuotaStore
{
    private int reservations = initialReservations;

    public int Reservations => Volatile.Read(ref reservations);

    public Task<TransitousQuotaReservationResult> TryReserveAsync(int configuredLimit, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var limit = Math.Clamp(configuredLimit, 0, TransitousQuotaLimits.MaximumRolling24HourReservations);
        while (true)
        {
            var current = Volatile.Read(ref reservations);
            if (current >= limit) return Task.FromResult(TransitousQuotaReservationResult.Exhausted);
            if (Interlocked.CompareExchange(ref reservations, current + 1, current) == current)
            {
                return Task.FromResult(TransitousQuotaReservationResult.Reserved);
            }
        }
    }
}

public static class GeoTestSupport
{
    public const string UserAgent = "Defender.TravelCalendarService/1.0 (+contact: https://www.openstreetmap.org/contact)";

    public static GeoOptions Options(Action<GeoOptions>? configure = null)
    {
        var options = new GeoOptions
        {
            UserAgentContact = "https://www.openstreetmap.org/contact",
            UserAgentProduct = "Defender.TravelCalendarService/1.0",
        };
        configure?.Invoke(options);
        return options;
    }

    public static IOptions<GeoOptions> Wrap(GeoOptions options) => Microsoft.Extensions.Options.Options.Create(options);

    public static HttpClient Client(HttpMessageHandler handler) => new(handler);
}
