using Xunit;

public sealed class MongoKeyFileInitializerTests
{
    [Fact]
    public void Command_WhenKeyFileAlreadyExists_DoesNotGenerateReplacement()
    {
        var existingFileGuard = MongoKeyFileInitializer.Command.IndexOf(
            "if [ ! -e \"$key_file\" ]; then",
            StringComparison.Ordinal);
        var generationCommand = MongoKeyFileInitializer.Command.IndexOf(
            "head -c 512 /dev/urandom | base64",
            StringComparison.Ordinal);
        Assert.True(existingFileGuard >= 0);

        var existingFileGuardEnd = MongoKeyFileInitializer.Command.IndexOf(
            "\nfi",
            existingFileGuard,
            StringComparison.Ordinal);

        Assert.True(existingFileGuardEnd > existingFileGuard);
        Assert.True(generationCommand > existingFileGuard && generationCommand < existingFileGuardEnd);
        Assert.DoesNotContain("cat \"$key_file\"", MongoKeyFileInitializer.Command);
        Assert.DoesNotContain("echo \"$key_file\"", MongoKeyFileInitializer.Command);
    }

    [Fact]
    public void Command_WhenKeyFileExists_SetsAndValidatesRequiredMetadata()
    {
        Assert.Contains("chown 999:999 \"$key_file\"", MongoKeyFileInitializer.Command);
        Assert.Contains("chmod 0400 \"$key_file\"", MongoKeyFileInitializer.Command);
        Assert.Contains("stat -c '%u:%g' \"$key_file\"", MongoKeyFileInitializer.Command);
        Assert.Contains("stat -c '%a' \"$key_file\"", MongoKeyFileInitializer.Command);
        Assert.Contains("wc -c < \"$key_file\"", MongoKeyFileInitializer.Command);
        Assert.Contains("\"$length\" -lt 6", MongoKeyFileInitializer.Command);
        Assert.Contains("\"$length\" -gt 1024", MongoKeyFileInitializer.Command);
    }
}
