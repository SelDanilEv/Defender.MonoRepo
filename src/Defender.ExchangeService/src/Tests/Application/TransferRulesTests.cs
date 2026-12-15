using Defender.ExchangeService.Application;

namespace Defender.ExchangeService.Tests.Application;

public sealed class TransferRulesTests
{
    [Theory]
    [InlineData(1)]
    [InlineData(60)]
    [InlineData(1440)]
    public void Validate_WhenTtlIsAtInclusiveBoundary_AcceptsUpload(int minutes)
    {
        var upload = CreateUpload(26_214_400, TimeSpan.FromMinutes(minutes));

        TransferRules.Validate(upload);
    }

    [Fact]
    public void Validate_WhenPayloadIsExactlyMaximum_AcceptsUpload()
    {
        var upload = CreateUpload(26_214_400, TimeSpan.FromMinutes(5));

        TransferRules.Validate(upload);
    }

    [Fact]
    public void Validate_WhenPayloadExceedsMaximum_ThrowsPayloadTooLarge()
    {
        var upload = CreateUpload(26_214_401, TimeSpan.FromMinutes(5));

        var exception = Assert.Throws<TransferValidationException>(() => TransferRules.Validate(upload));

        Assert.Equal(TransferValidationError.PayloadTooLarge, exception.Error);
    }

    [Theory]
    [InlineData(59)]
    [InlineData(86401)]
    public void Validate_WhenTtlIsOutsideBounds_ThrowsTimeToLiveOutOfRange(int seconds)
    {
        var upload = CreateUpload(1, TimeSpan.FromSeconds(seconds));

        var exception = Assert.Throws<TransferValidationException>(() => TransferRules.Validate(upload));

        Assert.Equal(TransferValidationError.TimeToLiveOutOfRange, exception.Error);
    }

    [Fact]
    public void Validate_WhenKindIsUnknown_ThrowsInvalidKind()
    {
        var upload = CreateUpload(1, TimeSpan.FromMinutes(5)) with { Kind = (TransferKind)99 };

        var exception = Assert.Throws<TransferValidationException>(() => TransferRules.Validate(upload));

        Assert.Equal(TransferValidationError.InvalidKind, exception.Error);
    }

    [Fact]
    public void Validate_WhenModeIsUnknown_ThrowsInvalidMode()
    {
        var upload = CreateUpload(1, TimeSpan.FromMinutes(5)) with { Mode = (TransferMode)99 };

        var exception = Assert.Throws<TransferValidationException>(() => TransferRules.Validate(upload));

        Assert.Equal(TransferValidationError.InvalidMode, exception.Error);
    }

    private static TransferUpload CreateUpload(int payloadSize, TimeSpan timeToLive) =>
        new(TransferKind.Text, null, TransferMode.SingleUse, new byte[payloadSize], timeToLive);
}
