namespace Defender.ExchangeService.Application;

public static class TransferRules
{
    public const int MaximumPayloadBytes = 25 * 1024 * 1024;
    public static readonly TimeSpan MinimumTimeToLive = TimeSpan.FromMinutes(1);
    public static readonly TimeSpan MaximumTimeToLive = TimeSpan.FromHours(24);

    public static void Validate(TransferUpload upload)
    {
        ArgumentNullException.ThrowIfNull(upload);
        ArgumentNullException.ThrowIfNull(upload.Payload);

        if (upload.Payload.Length > MaximumPayloadBytes)
            throw new TransferValidationException(TransferValidationError.PayloadTooLarge);
        if (upload.TimeToLive < MinimumTimeToLive || upload.TimeToLive > MaximumTimeToLive)
            throw new TransferValidationException(TransferValidationError.TimeToLiveOutOfRange);
        if (!Enum.IsDefined(upload.Kind))
            throw new TransferValidationException(TransferValidationError.InvalidKind);
        if (!Enum.IsDefined(upload.Mode))
            throw new TransferValidationException(TransferValidationError.InvalidMode);
    }
}
