using Defender.Portal.Application.Common.Interfaces.Services.Accounts;
using Defender.Portal.Application.DTOs.Auth;
using Defender.Portal.Application.Modules.Authorization.Commands;

namespace Defender.Portal.Tests.Handlers.Authorization;

public sealed class CreateAccountCommandHandlerTests
{
    [Fact]
    public void Validate_WhenRequiredValuesAreMissing_RejectsRequest()
    {
        var validator = new CreateAccountCommandValidator();

        var result = validator.Validate(new CreateAccountCommand(null!, "123", null!, null!));

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, error => error.PropertyName == nameof(CreateAccountCommand.Email));
        Assert.Contains(result.Errors, error => error.PropertyName == nameof(CreateAccountCommand.Nickname));
        Assert.Contains(result.Errors, error => error.PropertyName == nameof(CreateAccountCommand.Password));
    }

    [Fact]
    public async Task Handle_WhenRequestIsValid_PassesNonNullValuesToService()
    {
        const string email = "member@example.com";
        const string nickname = "member";
        const string phoneNumber = "123";
        const string password = "StrongPassword1!";
        var expected = new SessionDto { IsAuthenticated = true };
        var authorizationService = new Mock<IAuthorizationService>();
        authorizationService
            .Setup(service => service.CreateUserAccountAsync(email, nickname, phoneNumber, password))
            .ReturnsAsync(expected);
        var handler = new CreateAccountCommandHandler(authorizationService.Object);

        var result = await handler.Handle(
            new CreateAccountCommand(email, phoneNumber, nickname, password),
            CancellationToken.None);

        Assert.Same(expected, result);
        authorizationService.Verify(
            service => service.CreateUserAccountAsync(email, nickname, phoneNumber, password),
            Times.Once);
    }

    [Fact]
    public async Task Handle_WhenRequiredValueIsMissing_RejectsRequestBeforeServiceCall()
    {
        var authorizationService = new Mock<IAuthorizationService>();
        var handler = new CreateAccountCommandHandler(authorizationService.Object);

        await Assert.ThrowsAnyAsync<ArgumentException>(() => handler.Handle(
            new CreateAccountCommand(null, "123", "member", "StrongPassword1!"),
            CancellationToken.None));

        authorizationService.Verify(
            service => service.CreateUserAccountAsync(
                It.IsAny<string>(),
                It.IsAny<string>(),
                It.IsAny<string>(),
                It.IsAny<string>()),
            Times.Never);
    }

    [Fact]
    public async Task Handle_WhenPhoneNumberIsMissing_PassesEmptyValueToService()
    {
        const string email = "member@example.com";
        const string nickname = "member";
        const string password = "StrongPassword1!";
        var expected = new SessionDto { IsAuthenticated = true };
        var authorizationService = new Mock<IAuthorizationService>();
        authorizationService
            .Setup(service => service.CreateUserAccountAsync(email, nickname, string.Empty, password))
            .ReturnsAsync(expected);
        var handler = new CreateAccountCommandHandler(authorizationService.Object);

        var result = await handler.Handle(
            new CreateAccountCommand(email, null, nickname, password),
            CancellationToken.None);

        Assert.Same(expected, result);
        authorizationService.Verify(
            service => service.CreateUserAccountAsync(
                email,
                nickname,
                string.Empty,
                password),
            Times.Once);
    }
}
