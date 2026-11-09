namespace Defender.ExchangeService.Application;

public sealed record TransferPayload(
    TransferKind Kind,
    string? FileName,
    byte[] Payload);
