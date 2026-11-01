using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Application.DTOs.Itinerary;
using Defender.TravelCalendarService.Application.Models.Requests.Itinerary;
using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.Services;
using FluentValidation;

namespace Defender.TravelCalendarService.Application.Validators.Itinerary;

internal static class ItineraryLimits
{
    public const int MaxStops = 200;
    public const int MaxLegs = 200;
    public const int MaxPlaces = 500;
    public const int MaxName = 200;
    public const int MaxNotes = 4000;
    public const int MaxReference = 100;
    public const int MaxAddress = 300;
    public const int MaxUrl = 2000;
}

internal static class ItineraryRuleExtensions
{
    public static IRuleBuilderOptions<T, string?> MaxTextLength<T>(this IRuleBuilder<T, string?> rule, int maxLength)
        => rule.MaximumLength(maxLength).WithErrorCode(TravelItineraryErrorCodes.TextTooLong);

    public static IRuleBuilderOptions<T, string?> HttpUrl<T>(this IRuleBuilder<T, string?> rule)
        => rule.Must(value => string.IsNullOrWhiteSpace(value) || IsHttpUrl(value.Trim()))
            .WithErrorCode(TravelItineraryErrorCodes.UrlInvalid)
            .WithMessage("'{PropertyName}' must be an absolute http or https URL.");

    public static IRuleBuilderOptions<T, string?> KnownTimeZone<T>(this IRuleBuilder<T, string?> rule)
        => rule.Must(value => string.IsNullOrWhiteSpace(value) || ItineraryTimeZones.TryResolve(value.Trim()) is not null)
            .WithErrorCode(TravelItineraryErrorCodes.TimeZoneInvalid)
            .WithMessage("'{PropertyName}' is not a known IANA time zone.");

    public static IRuleBuilderOptions<T, int?> NonNegativeNumber<T>(this IRuleBuilder<T, int?> rule)
        => rule.Must(value => value is null or >= 0)
            .WithErrorCode(TravelItineraryErrorCodes.NumberNegative)
            .WithMessage("'{PropertyName}' must be non-negative.");

    private static bool IsHttpUrl(string value)
        => Uri.TryCreate(value, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);
}

public class GeoPointDtoValidator : AbstractValidator<GeoPointDto>
{
    public GeoPointDtoValidator()
    {
        RuleFor(item => item.Lat)
            .Must(value => double.IsFinite(value) && value is >= -90 and <= 90)
            .WithErrorCode(TravelItineraryErrorCodes.CoordinatesInvalid)
            .WithMessage("Latitude must be within -90..90.");
        RuleFor(item => item.Lng)
            .Must(value => double.IsFinite(value) && value is >= -180 and <= 180)
            .WithErrorCode(TravelItineraryErrorCodes.CoordinatesInvalid)
            .WithMessage("Longitude must be within -180..180.");
    }
}

public class ItineraryStopInputValidator : AbstractValidator<ItineraryStopInput>
{
    public ItineraryStopInputValidator()
    {
        RuleFor(item => item.Name)
            .Must(value => !string.IsNullOrWhiteSpace(value) && value.Trim().Length <= ItineraryLimits.MaxName)
            .WithErrorCode(TravelItineraryErrorCodes.NameInvalid)
            .WithMessage($"Name must contain 1-{ItineraryLimits.MaxName} characters.");
        RuleFor(item => item.Kind).IsInEnum();
        RuleFor(item => item.Location).NotNull().SetValidator(new GeoPointDtoValidator());
        RuleFor(item => item.Address).MaxTextLength(ItineraryLimits.MaxAddress);
        RuleFor(item => item.TimeZoneId).KnownTimeZone();
        RuleFor(item => item.Notes).MaxTextLength(ItineraryLimits.MaxNotes);
        RuleFor(item => item.HotelRef).MaxTextLength(ItineraryLimits.MaxReference);
    }
}

public class ItineraryLegInputValidator : AbstractValidator<ItineraryLegInput>
{
    public ItineraryLegInputValidator()
    {
        RuleFor(item => item.FromStopId).NotEmpty();
        RuleFor(item => item.ToStopId).NotEmpty();
        RuleFor(item => item.ToStopId)
            .NotEqual(item => item.FromStopId)
            .WithErrorCode(TravelItineraryErrorCodes.LegSameStop)
            .WithMessage("A leg must connect two different stops.");
        RuleFor(item => item.Mode).IsInEnum();
        RuleFor(item => item.Status).IsInEnum();
        RuleFor(item => item.RouteSource).IsInEnum();
        RuleFor(item => item.Carrier).MaxTextLength(ItineraryLimits.MaxReference);
        RuleFor(item => item.Number).MaxTextLength(ItineraryLimits.MaxReference);
        RuleFor(item => item.BookingRef).MaxTextLength(ItineraryLimits.MaxReference);
        RuleFor(item => item.BookingUrl).MaxTextLength(ItineraryLimits.MaxUrl);
        RuleFor(item => item.BookingUrl).HttpUrl();
        RuleFor(item => item.Notes).MaxTextLength(ItineraryLimits.MaxNotes);
        RuleFor(item => item.CostAmount)
            .Must(value => value is null or >= 0)
            .WithErrorCode(TravelItineraryErrorCodes.CostNegative)
            .WithMessage("Cost amount must be non-negative.");
        RuleFor(item => item.CurrencyCode)
            .Must(value => string.IsNullOrWhiteSpace(value) || IsUpperCaseThreeLetters(value.Trim()))
            .WithErrorCode(TravelItineraryErrorCodes.CurrencyInvalid)
            .WithMessage("Currency must be 3 upper-case letters.");
        RuleFor(item => item.CurrencyCode)
            .Must(value => !string.IsNullOrWhiteSpace(value))
            .When(item => item.CostAmount.HasValue)
            .WithErrorCode(TravelItineraryErrorCodes.CurrencyRequired)
            .WithMessage("Currency is required when a cost amount is set.");
        RuleFor(item => item.DistanceMeters).NonNegativeNumber();
        RuleFor(item => item.DurationSeconds).NonNegativeNumber();
    }

    private static bool IsUpperCaseThreeLetters(string value)
        => value.Length == 3 && value.All(character => character is >= 'A' and <= 'Z');
}

public class ItineraryPlaceInputValidator : AbstractValidator<ItineraryPlaceInput>
{
    public ItineraryPlaceInputValidator()
    {
        RuleFor(item => item.Name)
            .Must(value => !string.IsNullOrWhiteSpace(value) && value.Trim().Length <= ItineraryLimits.MaxName)
            .WithErrorCode(TravelItineraryErrorCodes.NameInvalid)
            .WithMessage($"Name must contain 1-{ItineraryLimits.MaxName} characters.");
        RuleFor(item => item.Location).NotNull().SetValidator(new GeoPointDtoValidator());
        RuleFor(item => item.Category).MaxTextLength(ItineraryLimits.MaxReference);
        RuleFor(item => item.Url).MaxTextLength(ItineraryLimits.MaxUrl);
        RuleFor(item => item.Url).HttpUrl();
        RuleFor(item => item.Notes).MaxTextLength(ItineraryLimits.MaxNotes);
        RuleFor(item => item.PlannedDurationMinutes).NonNegativeNumber();
    }
}
