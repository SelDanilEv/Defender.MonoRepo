using Defender.Common.Interfaces;
using Defender.DistributedCache;
using Defender.Portal.Application.Common.Interfaces.Services.Banking;
using Defender.Portal.Application.DTOs.Banking;
using Defender.Portal.Application.Modules.Wallet.Queries;

namespace Defender.Portal.Tests.Handlers.Wallet;

public sealed class GetWalletInfoQueryHandlerTests
{
    [Fact]
    public async Task Handle_WhenCacheMisses_ReturnsWalletFromService()
    {
        var accountId = Guid.NewGuid();
        var expected = new PortalWalletInfoDto { OwnerId = accountId, WalletNumber = 42 };
        var currentAccountAccessor = new Mock<ICurrentAccountAccessor>();
        var walletManagementService = new Mock<IWalletManagementService>();
        var distributedCache = new Mock<IDistributedCache>();
        currentAccountAccessor.Setup(accessor => accessor.GetAccountId()).Returns(accountId);
        walletManagementService.Setup(service => service.GetCurrentWalletInfoAsync()).ReturnsAsync(expected);
        distributedCache
            .Setup(cache => cache.Get<PortalWalletInfoDto>(
                It.IsAny<string>(),
                It.IsAny<Func<Task<PortalWalletInfoDto>>>(),
                It.IsAny<TimeSpan?>()))
            .Returns(async (
                string _,
                Func<Task<PortalWalletInfoDto>> loader,
                TimeSpan? _) =>
            {
                _ = await loader();
                return (PortalWalletInfoDto?)null;
            });
        var handler = new GetWalletInfoQueryHandler(
            currentAccountAccessor.Object,
            walletManagementService.Object,
            distributedCache.Object);

        var result = await handler.Handle(new GetWalletInfoQuery(), CancellationToken.None);

        Assert.Same(expected, result);
        walletManagementService.Verify(service => service.GetCurrentWalletInfoAsync(), Times.Once);
    }

    [Fact]
    public async Task Handle_WhenCacheHits_ReturnsCachedWalletWithoutServiceCall()
    {
        var accountId = Guid.NewGuid();
        var cached = new PortalWalletInfoDto { OwnerId = accountId, WalletNumber = 42 };
        var currentAccountAccessor = new Mock<ICurrentAccountAccessor>();
        var walletManagementService = new Mock<IWalletManagementService>();
        var distributedCache = new Mock<IDistributedCache>();
        currentAccountAccessor.Setup(accessor => accessor.GetAccountId()).Returns(accountId);
        distributedCache
            .Setup(cache => cache.Get<PortalWalletInfoDto>(
                It.IsAny<string>(),
                It.IsAny<Func<Task<PortalWalletInfoDto>>>(),
                It.IsAny<TimeSpan?>()))
            .ReturnsAsync(cached);
        var handler = new GetWalletInfoQueryHandler(
            currentAccountAccessor.Object,
            walletManagementService.Object,
            distributedCache.Object);

        var result = await handler.Handle(new GetWalletInfoQuery(), CancellationToken.None);

        Assert.Same(cached, result);
        walletManagementService.Verify(service => service.GetCurrentWalletInfoAsync(), Times.Never);
    }
}
