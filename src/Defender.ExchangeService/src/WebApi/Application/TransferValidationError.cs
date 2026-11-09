namespace Defender.ExchangeService.Application;

public enum TransferValidationError
{
    PayloadTooLarge,
    TimeToLiveOutOfRange,
    InvalidKind,
    InvalidMode
}
