namespace Defender.ExchangeService.Application;

public interface ITransferStore
{
    Task<TransferCreateResult> CreateAsync(TransferUpload upload, CancellationToken cancellationToken);

    Task<TransferPayload?> RedeemAsync(string code, CancellationToken cancellationToken);

    Task<int> CleanupAsync(CancellationToken cancellationToken);

    Task<bool> CheckHealthAsync(CancellationToken cancellationToken);
}
