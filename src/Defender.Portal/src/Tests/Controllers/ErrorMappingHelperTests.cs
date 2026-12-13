using Defender.Common.Errors;
using Defender.Portal.WebUI.ErrorMapping;

namespace Defender.Portal.Tests.Controllers;

public class ErrorMappingHelperTests
{
    [Fact]
    public void MapErrorCode_WhenEmailProviderFails_ReturnsEmailServiceUnavailable()
    {
        var result = ErrorMappingHelper.MapErrorCode(nameof(ErrorCode.ES_SendinBlueIssue));

        Assert.Equal(PortalUIErrorCodes.EmailServiceUnavailable, result);
    }

    [Fact]
    public void MapErrorCode_WhenCodeIsUnknown_ReturnsUnhandledError()
    {
        var result = ErrorMappingHelper.MapErrorCode("NotARealErrorCode");

        Assert.Equal(nameof(UIErrorCodes.UnhandledError), result);
    }

    [Fact]
    public void MapErrorCode_WhenCodeHasCommonUiMapping_ReturnsCommonUiCode()
    {
        var result = ErrorMappingHelper.MapErrorCode(nameof(ErrorCode.BR_ACC_InvalidAccessCode));

        Assert.Equal(nameof(UIErrorCodes.InvalidAccessCode), result);
    }
}
