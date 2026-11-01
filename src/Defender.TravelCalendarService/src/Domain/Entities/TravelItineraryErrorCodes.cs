namespace Defender.TravelCalendarService.Domain.Entities;

public static class TravelItineraryErrorCodes
{
    public const string StopHasLegs = "TRAVEL_ITINERARY_STOP_HAS_LEGS";
    public const string NameInvalid = "TRAVEL_ITINERARY_NAME_INVALID";
    public const string TextTooLong = "TRAVEL_ITINERARY_TEXT_TOO_LONG";
    public const string StopLimitExceeded = "TRAVEL_ITINERARY_STOP_LIMIT_EXCEEDED";
    public const string LegLimitExceeded = "TRAVEL_ITINERARY_LEG_LIMIT_EXCEEDED";
    public const string PlaceLimitExceeded = "TRAVEL_ITINERARY_PLACE_LIMIT_EXCEEDED";
    public const string CurrencyInvalid = "TRAVEL_ITINERARY_CURRENCY_INVALID";
    public const string CurrencyRequired = "TRAVEL_ITINERARY_CURRENCY_REQUIRED";
    public const string CostNegative = "TRAVEL_ITINERARY_COST_NEGATIVE";
    public const string NumberNegative = "TRAVEL_ITINERARY_NUMBER_NEGATIVE";
    public const string TimeZoneInvalid = "TRAVEL_ITINERARY_TIME_ZONE_INVALID";
    public const string UrlInvalid = "TRAVEL_ITINERARY_URL_INVALID";
    public const string CoordinatesInvalid = "TRAVEL_ITINERARY_COORDINATES_INVALID";
    public const string LegSameStop = "TRAVEL_ITINERARY_LEG_SAME_STOP";
    public const string StopNotFound = "TRAVEL_ITINERARY_STOP_NOT_FOUND";
    public const string DuplicateId = "TRAVEL_ITINERARY_DUPLICATE_ID";
    public const string ReorderMismatch = "TRAVEL_ITINERARY_REORDER_MISMATCH";
}
