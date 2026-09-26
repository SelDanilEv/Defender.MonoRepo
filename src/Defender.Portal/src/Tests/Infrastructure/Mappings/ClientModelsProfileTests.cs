using AutoMapper;
using Defender.Common.Clients.Identity;
using Defender.Common.Clients.Wallet;
using Defender.Portal.Application.DTOs.Auth;
using Defender.Portal.Application.DTOs.Banking;
using Defender.Portal.Infrastructure.Mappings;
using Microsoft.Extensions.Logging.Abstractions;

namespace Defender.Portal.Tests.Infrastructure.Mappings;

public class ClientModelsProfileTests
{
    private readonly IMapper _mapper;

    public ClientModelsProfileTests()
    {
        var configuration = new MapperConfiguration(
            config => config.AddProfile<ClientModelsProfile>(),
            new NullLoggerFactory());
        _mapper = configuration.CreateMapper();
    }

    [Fact]
    public void MapWalletInfo_WhenCurrencyAccountsAreMissing_UsesUsdAndEmptyAccounts()
    {
        var source = new WalletDto
        {
            OwnerId = Guid.NewGuid(),
            WalletNumber = 42,
            CurrencyAccounts = null,
        };

        var result = _mapper.Map<PortalWalletInfoDto>(source);

        Assert.Equal("USD", result.DefaultCurrency);
        Assert.NotNull(result.CurrencyAccounts);
        Assert.Empty(result.CurrencyAccounts);
    }

    [Fact]
    public void MapLoginResponse_WhenNestedIdentityDataIsMissing_UsesSafeSessionDefaults()
    {
        var source = new LoginResponse
        {
            Token = "portal-token",
        };

        var result = _mapper.Map<SessionDto>(source);

        Assert.True(result.IsAuthenticated);
        Assert.Equal("portal-token", result.Token);
        var user = Assert.IsType<Application.DTOs.Accounts.PortalAccountDto>(result.User);
        Assert.Equal(Guid.Empty, user.Id);
        Assert.Null(user.Email);
        Assert.Null(user.Nickname);
        Assert.Null(user.Phone);
        Assert.Equal(default, user.CreatedDate);
        Assert.False(user.IsEmailVerified);
        Assert.False(user.IsPhoneVerified);
        Assert.Empty(user.Roles);
    }

    [Fact]
    public void MapWalletInfo_WhenCurrencyAccountsAreComplete_PreservesWalletAndAccountValues()
    {
        var ownerId = Guid.NewGuid();
        var source = new WalletDto
        {
            OwnerId = ownerId,
            WalletNumber = 42,
            CurrencyAccounts =
            [
                new CurrencyAccount
                {
                    Currency = CurrencyAccountCurrency.EUR,
                    Balance = 125,
                    IsDefault = true,
                },
                new CurrencyAccount
                {
                    Currency = CurrencyAccountCurrency.USD,
                    Balance = 375,
                    IsDefault = false,
                },
            ],
        };

        var result = _mapper.Map<PortalWalletInfoDto>(source);

        Assert.Equal(ownerId, result.OwnerId);
        Assert.Equal(42, result.WalletNumber);
        Assert.Equal("EUR", result.DefaultCurrency);
        var currencyAccounts = Assert.IsType<List<CurrencyAccountDto>>(result.CurrencyAccounts);

        Assert.Equal(
            [
                ("EUR", 125),
                ("USD", 375),
            ],
            currencyAccounts.Select(account => (account.Currency, account.Balance)));
    }

    [Fact]
    public void MapLoginResponse_WhenNestedIdentityDataIsComplete_PreservesIdentityValues()
    {
        var userId = Guid.NewGuid();
        var createdDate = new DateTime(2026, 8, 10, 12, 0, 0, DateTimeKind.Utc);
        var source = new LoginResponse
        {
            Token = "portal-token",
            UserInfo = new UserDto
            {
                Id = userId,
                Email = "demo@demo.com",
                Nickname = "Demo",
                PhoneNumber = "+48123456789",
                CreatedDate = createdDate,
            },
            AccountInfo = new AccountDto
            {
                IsEmailVerified = true,
                IsPhoneVerified = true,
                Roles = ["User", "Admin"],
            },
        };

        var result = _mapper.Map<SessionDto>(source);
        var user = Assert.IsType<Application.DTOs.Accounts.PortalAccountDto>(result.User);

        Assert.Equal(userId, user.Id);
        Assert.Equal("demo@demo.com", user.Email);
        Assert.Equal("Demo", user.Nickname);
        Assert.Equal("+48123456789", user.Phone);
        Assert.Equal(createdDate, user.CreatedDate);
        Assert.True(user.IsEmailVerified);
        Assert.True(user.IsPhoneVerified);
        Assert.Equal(["User", "Admin"], user.Roles);
    }
}
