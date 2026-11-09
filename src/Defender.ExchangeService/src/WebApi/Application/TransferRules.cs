namespace Defender.ExchangeService.Application;

public static class TransferRules
{
    public const int MaximumPayloadBytes = 5_000_000;

    public static void Validate(TransferUpload upload)
    {
        ArgumentNullException.ThrowIfNull(upload);
        ArgumentNullException.ThrowIfNull(upload.Payload);

        if (upload.Payload.Length > MaximumPayloadBytes)
            throw new TransferValidationException(TransferValidationError.PayloadTooLarge);
        if (upload.TimeToLive < TimeSpan.FromMinutes(1) || upload.TimeToLive > TimeSpan.FromMinutes(60))
            throw new TransferValidationException(TransferValidationError.TimeToLiveOutOfRange);
        if (!Enum.IsDefined(upload.Kind))
            throw new TransferValidationException(TransferValidationError.InvalidKind);
        if (!Enum.IsDefined(upload.Mode))
            throw new TransferValidationException(TransferValidationError.InvalidMode);
    }
}
