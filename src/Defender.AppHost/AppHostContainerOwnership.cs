using System.Security.Cryptography;
using System.Text;
using Aspire.Hosting;
using Aspire.Hosting.ApplicationModel;

public static class AppHostContainerOwnership
{
    public const string OwnerLabelKey = "com.defender.apphost.owner";
    public const string OwnerLabelValue = "defender-mono-repo";
    public const string CheckoutHashLabelKey = "com.defender.apphost.checkout-sha256";

    public static string GetAppHostProjectPath(string repositoryRoot) =>
        Path.GetFullPath(Path.Combine(repositoryRoot, "src", "Defender.AppHost", "Defender.AppHost.csproj"));

    public static string GetCheckoutHash(string appHostProjectPath)
    {
        var canonicalPath = Path.GetFullPath(appHostProjectPath).ToUpperInvariant();
        var pathBytes = Encoding.UTF8.GetBytes(canonicalPath);
        return Convert.ToHexString(SHA256.HashData(pathBytes)).ToLowerInvariant();
    }

    public static IResourceBuilder<TResource> WithCheckoutOwnership<TResource>(
        this IResourceBuilder<TResource> resourceBuilder,
        string appHostProjectPath)
        where TResource : ContainerResource
    {
        var checkoutHash = GetCheckoutHash(appHostProjectPath);
        return resourceBuilder.WithContainerRuntimeArgs(
        [
            "--label",
            $"{OwnerLabelKey}={OwnerLabelValue}",
            "--label",
            $"{CheckoutHashLabelKey}={checkoutHash}"
        ]);
    }
}
