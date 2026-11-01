using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.Exceptions;

namespace Defender.TravelCalendarService.Domain.Services;

internal static class ItineraryFieldRules
{
    public const int MaxStops = 200;
    public const int MaxLegs = 200;
    public const int MaxPlaces = 500;
    public const int MaxNameLength = 200;
    public const int MaxNotesLength = 4000;
    public const int MaxReferenceLength = 100;
    public const int MaxAddressLength = 300;
    public const int MaxUrlLength = 2000;

    public static string RequireName(string? value)
    {
        var result = value?.Trim() ?? string.Empty;
        if (result.Length is 0 or > MaxNameLength)
        {
            throw Invalid(TravelItineraryErrorCodes.NameInvalid, $"Name must contain 1-{MaxNameLength} characters.");
        }

        return result;
    }

    public static string? OptionalText(string? value, int maxLength, string fieldName)
    {
        var result = value?.Trim();
        if (string.IsNullOrEmpty(result))
        {
            return null;
        }

        if (result.Length > maxLength)
        {
            throw Invalid(TravelItineraryErrorCodes.TextTooLong, $"{fieldName} must not exceed {maxLength} characters.");
        }

        return result;
    }

    public static string? OptionalHttpUrl(string? value, string fieldName)
    {
        var result = OptionalText(value, MaxUrlLength, fieldName);
        if (result is null)
        {
            return null;
        }

        var isHttp = Uri.TryCreate(result, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);
        return isHttp
            ? result
            : throw Invalid(TravelItineraryErrorCodes.UrlInvalid, $"{fieldName} must be an absolute http or https URL.");
    }

    public static string? OptionalTimeZoneId(string? value)
    {
        var result = OptionalText(value, MaxReferenceLength, "TimeZoneId");
        return result is null || ItineraryTimeZones.TryResolve(result) is not null
            ? result
            : throw Invalid(TravelItineraryErrorCodes.TimeZoneInvalid, $"Unknown time zone '{result}'.");
    }

    public static (decimal? Amount, string? Currency) CostWithCurrency(decimal? amount, string? currencyCode)
    {
        var currency = currencyCode?.Trim();
        if (string.IsNullOrEmpty(currency))
        {
            currency = null;
        }

        if (currency is not null && !IsUpperCaseThreeLetters(currency))
        {
            throw Invalid(TravelItineraryErrorCodes.CurrencyInvalid, "Currency must be 3 upper-case letters.");
        }

        if (amount is null)
        {
            return (null, currency);
        }

        if (amount < 0)
        {
            throw Invalid(TravelItineraryErrorCodes.CostNegative, "Cost amount must be non-negative.");
        }

        return currency is null
            ? throw Invalid(TravelItineraryErrorCodes.CurrencyRequired, "Currency is required when a cost amount is set.")
            : (amount, currency);
    }

    public static int? NonNegative(int? value, string fieldName)
        => value is < 0
            ? throw Invalid(TravelItineraryErrorCodes.NumberNegative, $"{fieldName} must be non-negative.")
            : value;

    public static void EnsureLimit(int count, int max, string code, string itemName)
    {
        if (count > max)
        {
            throw Invalid(code, $"An itinerary holds at most {max} {itemName}.");
        }
    }

    public static TravelCalendarValidationException Invalid(string code, string message) => new(code, message);

    private static bool IsUpperCaseThreeLetters(string value)
        => value.Length == 3 && value.All(character => character is >= 'A' and <= 'Z');
}
