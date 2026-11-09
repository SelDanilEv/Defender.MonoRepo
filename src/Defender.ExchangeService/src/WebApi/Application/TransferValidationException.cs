namespace Defender.ExchangeService.Application;

public sealed class TransferValidationException(TransferValidationError error)
    : ArgumentException($"Transfer upload failed validation: {error}.")
{
    public TransferValidationError Error { get; } = error;
}
