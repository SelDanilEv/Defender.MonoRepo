using Defender.Portal.Application.Common.Interfaces.Services;
using Defender.Portal.Application.Modules.Verification.Commands;

namespace Defender.Portal.Tests.Handlers.Verification;

public sealed class SendPasswordResetCodeCommandHandlerTests
{
    [Fact]
    public void Validate_WhenEmailIsMissing_RejectsRequest()
    {
        var validator = new SendPasswordResetCodeCommandValidator();

        var result = validator.Validate(new SendPasswordResetCodeCommand());

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, error => error.PropertyName == nameof(SendPasswordResetCodeCommand.Email));
    }

    [Fact]
    public async Task Handle_WhenEmailIsValid_PassesNonNullEmailToService()
    {
        const string email = "member@example.com";
        var expected = Guid.NewGuid();
        var accessCodeService = new Mock<IAccessCodeService>();
        accessCodeService
            .Setup(service => service.SendPasswordResetAccessCodeAsync(email))
            .ReturnsAsync(expected);
        var handler = new SendPasswordResetCodeCommandHandler(accessCodeService.Object);

        var result = await handler.Handle(
            new SendPasswordResetCodeCommand { Email = email },
            CancellationToken.None);

        Assert.Equal(expected, result);
        accessCodeService.Verify(service => service.SendPasswordResetAccessCodeAsync(email), Times.Once);
    }

    [Fact]
    public async Task Handle_WhenEmailIsMissing_RejectsRequestBeforeServiceCall()
    {
        var accessCodeService = new Mock<IAccessCodeService>();
        var handler = new SendPasswordResetCodeCommandHandler(accessCodeService.Object);

        await Assert.ThrowsAnyAsync<ArgumentException>(() => handler.Handle(
            new SendPasswordResetCodeCommand(),
            CancellationToken.None));

        accessCodeService.Verify(
            service => service.SendPasswordResetAccessCodeAsync(It.IsAny<string>()),
            Times.Never);
    }

    [Fact]
    public async Task Handle_WhenEmailIsWhitespace_RejectsRequestBeforeServiceCall()
    {
        var accessCodeService = new Mock<IAccessCodeService>();
        var handler = new SendPasswordResetCodeCommandHandler(accessCodeService.Object);

        await Assert.ThrowsAsync<ArgumentException>(() => handler.Handle(
            new SendPasswordResetCodeCommand { Email = " " },
            CancellationToken.None));

        accessCodeService.Verify(
            service => service.SendPasswordResetAccessCodeAsync(It.IsAny<string>()),
            Times.Never);
    }
}
