namespace Defender.ExchangeService.Application;

public sealed record TransferUpload(
    TransferKind Kind,
    string? FileName,
    TransferMode Mode,
    byte[] Payload,
    TimeSpan TimeToLive);
