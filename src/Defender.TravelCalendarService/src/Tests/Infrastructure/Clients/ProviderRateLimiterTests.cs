using Defender.TravelCalendarService.Infrastructure.Geo;

namespace Defender.TravelCalendarService.Tests.Infrastructure.Clients;

public class ProviderRateLimiterTests
{
    [Fact]
    public async Task WaitAsync_WhenFirstCall_DoesNotDelay()
    {
        var clock = new FakeGeoClock();

        await new ProviderRateLimiter(clock, TimeSpan.FromSeconds(1)).WaitAsync(CancellationToken.None);

        Assert.Empty(clock.Delays);
    }

    [Fact]
    public async Task WaitAsync_WhenCalledImmediatelyAgain_DelaysFullInterval()
    {
        var clock = new FakeGeoClock();
        var limiter = new ProviderRateLimiter(clock, TimeSpan.FromSeconds(1));

        await limiter.WaitAsync(CancellationToken.None);
        await limiter.WaitAsync(CancellationToken.None);
        await limiter.WaitAsync(CancellationToken.None);

        Assert.Equal([TimeSpan.FromSeconds(1), TimeSpan.FromSeconds(1)], clock.Delays);
    }

    [Fact]
    public async Task WaitAsync_WhenPartOfIntervalElapsed_DelaysRemainder()
    {
        var clock = new FakeGeoClock();
        var limiter = new ProviderRateLimiter(clock, TimeSpan.FromSeconds(1));
        await limiter.WaitAsync(CancellationToken.None);
        clock.UtcNow += TimeSpan.FromMilliseconds(400);

        await limiter.WaitAsync(CancellationToken.None);

        Assert.Equal([TimeSpan.FromMilliseconds(600)], clock.Delays);
    }

    [Fact]
    public async Task WaitAsync_WhenIntervalFullyElapsed_DoesNotDelay()
    {
        var clock = new FakeGeoClock();
        var limiter = new ProviderRateLimiter(clock, TimeSpan.FromSeconds(1));
        await limiter.WaitAsync(CancellationToken.None);
        clock.UtcNow += TimeSpan.FromSeconds(2);

        await limiter.WaitAsync(CancellationToken.None);

        Assert.Empty(clock.Delays);
    }
}
