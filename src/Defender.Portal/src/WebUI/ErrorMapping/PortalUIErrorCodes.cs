namespace Defender.Portal.WebUI.ErrorMapping;

// Portal-only UI codes; adding them to Defender.Common.UIErrorCodes would rebuild every service in CI.
public static class PortalUIErrorCodes
{
    public const string EmailServiceUnavailable = nameof(EmailServiceUnavailable);
}
