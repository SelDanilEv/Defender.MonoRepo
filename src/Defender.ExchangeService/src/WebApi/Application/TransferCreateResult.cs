namespace Defender.ExchangeService.Application;

public sealed record TransferCreateResult(
    string? Code,
    DateTimeOffset? ExpiresAtUtc,
    TransferCreateRejection? Rejection)
{
    public bool Succeeded => Rejection is null && Code is not null && ExpiresAtUtc.HasValue;

    public static TransferCreateResult Created(string code, DateTimeOffset expiresAtUtc) =>
        new(code, expiresAtUtc, null);

    public static TransferCreateResult Rejected(TransferCreateRejection rejection) =>
        new(null, null, rejection);
}
