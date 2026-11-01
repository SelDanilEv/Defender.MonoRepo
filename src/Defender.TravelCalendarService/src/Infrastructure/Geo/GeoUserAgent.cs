using System.Globalization;
using System.Net.Mail;
using Defender.TravelCalendarService.Application.Geo;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

internal static class GeoUserAgent
{
    private const string TokenPunctuation = "!#$%&'*+-.^_`|~";

    public static string Create(GeoOptions options)
    {
        if (!IsProductVersion(options.UserAgentProduct))
        {
            throw new GeoConfigurationException("Configure GeoOptions.UserAgentProduct as a product/version token before using external geo providers.");
        }

        if (!IsContact(options.UserAgentContact))
        {
            throw new GeoConfigurationException("Configure GeoOptions.UserAgentContact as a valid email address or HTTPS contact URL on a non-example domain before using external geo providers.");
        }

        return $"{options.UserAgentProduct} (+contact: {options.UserAgentContact})";
    }

    private static bool IsProductVersion(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return false;
        var separator = value.IndexOf('/');
        return separator > 0
            && separator == value.LastIndexOf('/')
            && IsToken(value.AsSpan(0, separator))
            && IsToken(value.AsSpan(separator + 1));
    }

    private static bool IsToken(ReadOnlySpan<char> value)
    {
        if (value.IsEmpty) return false;
        foreach (var character in value)
        {
            if (!char.IsAsciiLetterOrDigit(character) && TokenPunctuation.IndexOf(character) < 0) return false;
        }

        return true;
    }

    private static bool IsContact(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)
            || value.Any(character => char.IsControl(character) || char.IsWhiteSpace(character) || character is '(' or ')' or '<' or '>' or '\\'))
            return false;

        if (value.Contains("placeholder", StringComparison.OrdinalIgnoreCase)
            || value.Contains("set-contact", StringComparison.OrdinalIgnoreCase)
            || value.Contains("change-me", StringComparison.OrdinalIgnoreCase)
            || value.Contains("your-contact", StringComparison.OrdinalIgnoreCase))
            return false;

        if (MailAddress.TryCreate(value, out var email)
            && email.Address.Equals(value, StringComparison.Ordinal)
            && email.DisplayName.Length == 0)
            return IsAllowedHost(email.Host);

        return Uri.TryCreate(value, UriKind.Absolute, out var uri)
            && uri.Scheme.Equals(Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase)
            && uri.UserInfo.Length == 0
            && uri.HostNameType == UriHostNameType.Dns
            && IsAllowedHost(uri.Host);
    }

    private static bool IsAllowedHost(string host)
    {
        string normalized;
        try
        {
            normalized = new IdnMapping().GetAscii(host.TrimEnd('.')).ToLowerInvariant();
        }
        catch (ArgumentException)
        {
            return false;
        }

        var labels = normalized.Split('.');
        return labels.Length >= 2
            && labels.All(IsDomainLabel)
            && !labels.Contains("example", StringComparer.Ordinal)
            && labels[^1] is not ("invalid" or "test" or "localhost" or "local");
    }

    private static bool IsDomainLabel(string label) => label.Length is > 0 and <= 63
        && char.IsAsciiLetterOrDigit(label[0])
        && char.IsAsciiLetterOrDigit(label[^1])
        && label.All(character => char.IsAsciiLetterOrDigit(character) || character == '-');
}
