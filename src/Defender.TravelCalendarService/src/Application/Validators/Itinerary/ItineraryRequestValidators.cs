using Defender.TravelCalendarService.Application.Models.Requests.Itinerary;
using Defender.TravelCalendarService.Domain.Entities;
using FluentValidation;

namespace Defender.TravelCalendarService.Application.Validators.Itinerary;

internal static class ExpectedVersionRules
{
    public static IRuleBuilderOptions<T, long> NonNegativeVersion<T>(this IRuleBuilder<T, long> rule)
        => rule.GreaterThanOrEqualTo(0L).WithMessage("ExpectedVersion must be zero or greater.");
}

public class ReplaceItineraryRequestValidator : AbstractValidator<ReplaceItineraryRequest>
{
    public ReplaceItineraryRequestValidator()
    {
        RuleFor(item => item.ExpectedVersion).NonNegativeVersion();
        RuleFor(item => item.DefaultTimeZoneId).KnownTimeZone();
        RuleFor(item => item.Stops).NotNull();
        RuleFor(item => item.Legs).NotNull();
        RuleFor(item => item.Places).NotNull();
        ItineraryCollectionRules.Apply(this, item => item.Stops, item => item.Legs, item => item.Places);
    }
}

public class ValidateItineraryRequestValidator : AbstractValidator<ValidateItineraryRequest>
{
    public ValidateItineraryRequestValidator()
    {
        RuleFor(item => item.Stops).NotNull();
        RuleFor(item => item.Legs).NotNull();
        RuleFor(item => item.Places).NotNull();
        ItineraryCollectionRules.Apply(this, item => item.Stops, item => item.Legs, item => item.Places);
    }
}

internal static class ItineraryCollectionRules
{
    public static void Apply<T>(
        AbstractValidator<T> validator,
        System.Linq.Expressions.Expression<Func<T, IEnumerable<ItineraryStopInput>>> stops,
        System.Linq.Expressions.Expression<Func<T, IEnumerable<ItineraryLegInput>>> legs,
        System.Linq.Expressions.Expression<Func<T, IEnumerable<ItineraryPlaceInput>>> places)
    {
        validator.RuleFor(stops)
            .Must(list => list is null || list.Count() <= ItineraryLimits.MaxStops)
            .WithErrorCode(TravelItineraryErrorCodes.StopLimitExceeded)
            .WithMessage($"An itinerary holds at most {ItineraryLimits.MaxStops} stops.");
        validator.RuleFor(legs)
            .Must(list => list is null || list.Count() <= ItineraryLimits.MaxLegs)
            .WithErrorCode(TravelItineraryErrorCodes.LegLimitExceeded)
            .WithMessage($"An itinerary holds at most {ItineraryLimits.MaxLegs} legs.");
        validator.RuleFor(places)
            .Must(list => list is null || list.Count() <= ItineraryLimits.MaxPlaces)
            .WithErrorCode(TravelItineraryErrorCodes.PlaceLimitExceeded)
            .WithMessage($"An itinerary holds at most {ItineraryLimits.MaxPlaces} places.");
        validator.RuleForEach(stops).NotNull().SetValidator(new ItineraryStopInputValidator());
        validator.RuleForEach(legs).NotNull().SetValidator(new ItineraryLegInputValidator());
        validator.RuleForEach(places).NotNull().SetValidator(new ItineraryPlaceInputValidator());
    }
}

public class UpsertStopRequestValidator : AbstractValidator<UpsertStopRequest>
{
    public UpsertStopRequestValidator()
    {
        RuleFor(item => item.ExpectedVersion).NonNegativeVersion();
        RuleFor(item => item.Stop).NotNull().SetValidator(new ItineraryStopInputValidator());
    }
}

public class UpsertLegRequestValidator : AbstractValidator<UpsertLegRequest>
{
    public UpsertLegRequestValidator()
    {
        RuleFor(item => item.ExpectedVersion).NonNegativeVersion();
        RuleFor(item => item.Leg).NotNull().SetValidator(new ItineraryLegInputValidator());
    }
}

public class UpsertPlaceRequestValidator : AbstractValidator<UpsertPlaceRequest>
{
    public UpsertPlaceRequestValidator()
    {
        RuleFor(item => item.ExpectedVersion).NonNegativeVersion();
        RuleFor(item => item.Place).NotNull().SetValidator(new ItineraryPlaceInputValidator());
    }
}

public class ReorderStopsRequestValidator : AbstractValidator<ReorderStopsRequest>
{
    public ReorderStopsRequestValidator()
    {
        RuleFor(item => item.ExpectedVersion).NonNegativeVersion();
        RuleFor(item => item.StopIds).NotNull().NotEmpty()
            .WithErrorCode(TravelItineraryErrorCodes.ReorderMismatch);
        RuleFor(item => item.StopIds)
            .Must(list => list is null || list.Count <= ItineraryLimits.MaxStops)
            .WithErrorCode(TravelItineraryErrorCodes.StopLimitExceeded)
            .WithMessage($"An itinerary holds at most {ItineraryLimits.MaxStops} stops.");
    }
}

public class ComputeLegRouteRequestValidator : AbstractValidator<ComputeLegRouteRequest>
{
    public ComputeLegRouteRequestValidator() => RuleFor(item => item.ExpectedVersion).NonNegativeVersion();
}

public class DeleteItineraryItemRequestValidator : AbstractValidator<DeleteItineraryItemRequest>
{
    public DeleteItineraryItemRequestValidator() => RuleFor(item => item.ExpectedVersion).NonNegativeVersion();
}
