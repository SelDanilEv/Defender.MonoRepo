namespace Defender.TravelCalendarService.Domain.Enums;

public enum WarningCode
{
    LegOverlap,
    ArrivalAfterNextDeparture,
    MissingLeg,
    TransferBufferTooShort,
    StopOutsideTripDates,
    MissingTimeZone,
    NegativeDuration,
    OffsetZoneMismatch,
}
