using Defender.TravelCalendarService.Domain.Exceptions;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace Defender.TravelCalendarService.Application.Services.Itinerary;

public class ItineraryRequestValidator(IServiceProvider serviceProvider)
{
    public const string GenericErrorCode = "TRAVEL_ITINERARY_INVALID_REQUEST";
    private const string CodePrefix = "TRAVEL_ITINERARY_";
    private const int MaxReportedFailures = 5;

    public void EnsureValid<TRequest>(TRequest request)
    {
        var validator = serviceProvider.GetRequiredService<IValidator<TRequest>>();
        var result = validator.Validate(request);
        if (result.IsValid)
        {
            return;
        }

        var code = result.Errors
            .Select(failure => failure.ErrorCode)
            .FirstOrDefault(errorCode => errorCode.StartsWith(CodePrefix, StringComparison.Ordinal)) ?? GenericErrorCode;
        var message = string.Join(" ", result.Errors.Take(MaxReportedFailures).Select(failure => failure.ErrorMessage));
        throw new TravelCalendarValidationException(code, message);
    }
}
