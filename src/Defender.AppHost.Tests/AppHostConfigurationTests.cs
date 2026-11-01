using Xunit;

public sealed class AppHostConfigurationTests
{
    [Fact]
    public void EnsureDevelopmentEnvironment_WhenEnvironmentIsProduction_ThrowsWithLaunchInstructions()
    {
        var exception = Assert.Throws<InvalidOperationException>(() =>
            AppHostConfiguration.EnsureDevelopmentEnvironment("Production"));

        Assert.Contains("Development", exception.Message);
        Assert.Contains("DOTNET_ENVIRONMENT", exception.Message);
    }

    [Fact]
    public void DevelopmentLaunchProfiles_WhenRead_ConfigureAppHostEnvironment()
    {
        var repositoryRoot = FindRepositoryRoot();
        var launchSettings = ReadProfile(
            Path.Combine(repositoryRoot, "src", "Defender.AppHost", "Properties", "launchSettings.json"),
            "Defender.AppHost");
        var aspireRunSettings = ReadProfile(
            Path.Combine(repositoryRoot, "src", "Defender.AppHost", "apphost.run.json"),
            "Development");

        AssertDevelopmentEnvironment(launchSettings);
        AssertDevelopmentEnvironment(aspireRunSettings);
    }

    [Fact]
    public void AspireParameterNames_WhenDerivedFromAllSecretKeys_AreValidAndUnique()
    {
        var parameterNames = AppHostConfiguration.AllSecretNames.ToDictionary(
            secretName => secretName,
            AppHostConfiguration.CreateAspireParameterName,
            StringComparer.Ordinal);

        Assert.Equal("secret-telegram-bottoken", parameterNames["Telegram__BotToken"]);
        Assert.All(parameterNames.Values, parameterName =>
        {
            Assert.True(char.IsAsciiLetterLower(parameterName[0]));
            Assert.True(char.IsAsciiLetterOrDigit(parameterName[^1]));
            Assert.DoesNotContain("--", parameterName);
            Assert.All(parameterName, character =>
                Assert.True(char.IsAsciiLetterLower(character) || char.IsAsciiDigit(character) || character == '-'));
        });
        Assert.Equal(parameterNames.Count, parameterNames.Values.Distinct(StringComparer.OrdinalIgnoreCase).Count());
    }

    [Fact]
    public void ParseSecrets_ReadsKnownKeysWithoutExposingUnknownEntries()
    {
        var secrets = AppHostConfiguration.ParseSecrets("""
            # Local-only values
            Defender_App_JwtSecret="jwt=value"
            Defender_App_SecretsEncryptionKey=crypto-key
            Telegram__BotToken="telegram-bot-token"
            Telegram__WebhookSecret=telegram-webhook-secret
            ProductionOnlySecret=do-not-forward
            """);

        Assert.Equal("jwt=value", secrets["Defender_App_JwtSecret"]);
        Assert.Equal("crypto-key", secrets["Defender_App_SecretsEncryptionKey"]);
        Assert.Equal("telegram-bot-token", secrets["Telegram__BotToken"]);
        Assert.Equal("telegram-webhook-secret", secrets["Telegram__WebhookSecret"]);
        Assert.DoesNotContain("ProductionOnlySecret", secrets.Keys);
    }

    [Fact]
    public void ParseSecrets_InvalidLineDoesNotEchoItsContents()
    {
        var exception = Assert.Throws<InvalidDataException>(() =>
            AppHostConfiguration.ParseSecrets("private-value-without-a-key"));

        Assert.DoesNotContain("private-value", exception.Message);
    }

    [Fact]
    public void ValidateRequiredSecrets_RequiresMongoEncryptionKeyAndJwt()
    {
        var exception = Assert.Throws<InvalidOperationException>(() =>
            AppHostConfiguration.ValidateRequiredSecrets(
                new Dictionary<string, string> { ["Defender_App_JwtSecret"] = "test-value" }));

        Assert.Contains("Defender_App_SecretsEncryptionKey", exception.Message);
        Assert.DoesNotContain("test-value", exception.Message);
    }

    [Fact]
    public void JwtSecret_IsForwardedToPortalTravelCalendarAndCarService()
    {
        const string jwtSecret = "synthetic-shared-jwt-key";
        var secretsFile = CreateTemporarySecretsFile(
            $"Defender_App_SecretsEncryptionKey=synthetic-encryption-key\nDefender_App_JwtSecret={jwtSecret}");

        try
        {
            var secrets = AppHostConfiguration.LoadSecrets(Path.GetDirectoryName(secretsFile)!, secretsFile);
            var applications = AppHostConfiguration.Applications.ToDictionary(application => application.Name, StringComparer.Ordinal);
            var targetNames = new[] { "portal", "travel-calendar", "car-service" };

            foreach (var targetName in targetNames)
            {
                var application = applications[targetName];
                var forwardedSecrets = AppHostConfiguration.SecretsFor(application, secrets);

                Assert.Contains("Defender_App_JwtSecret", application.RequiredSecrets ?? []);
                Assert.Contains("Defender_App_JwtSecret", forwardedSecrets);
                Assert.Equal(jwtSecret, secrets[forwardedSecrets.Single(secretName => secretName == "Defender_App_JwtSecret")]);
            }
        }
        finally
        {
            DeleteTemporarySecretsFile(secretsFile);
        }
    }

    [Fact]
    public void Applications_ExposeExpectedInfrastructureAndServiceUrlBindings()
    {
        var applications = AppHostConfiguration.Applications;
        var byName = applications.ToDictionary(application => application.Name, StringComparer.Ordinal);
        var infrastructureDependencies = new[] { "mongo-init", "cache-database", "kafka" };

        Assert.Equal(13, applications.Count);
        Assert.Equal(13, applications.Select(application => application.Port).Distinct().Count());
        Assert.All(applications, application => Assert.Contains("mongo-init", application.WaitForResources));
        Assert.Equal(AppHostConfiguration.PortalHealthCheckPath, byName["portal"].HealthCheckPath);
        Assert.Equal(
            ["job-scheduler", "personal-food-advisor", "risk-games", "wallet"],
            applications.Where(application => application.UsesKafka).Select(application => application.Name).Order().ToArray());
        Assert.Equal(
            ["portal", "travel-calendar", "wallet"],
            applications.Where(application => application.UsesPostgres).Select(application => application.Name).Order().ToArray());
        Assert.All(applications.SelectMany(application => application.ServiceUrls ?? []), binding =>
            Assert.Contains(binding.TargetApplication, byName.Keys));
        Assert.All(applications.SelectMany(application => application.WaitForResources), dependency =>
            Assert.Contains(dependency, infrastructureDependencies));

        var portalTargets = byName["portal"].ServiceUrls!.Select(binding => binding.TargetApplication).ToHashSet(StringComparer.Ordinal);
        Assert.Equal(
            ["budget-tracker", "car-service", "health-care", "identity", "personal-food-advisor", "risk-games", "travel-calendar", "user-management", "wallet"],
            portalTargets.Order().ToArray());
    }

    [Fact]
    public void JavaScriptApplications_ExposePortalResourcesForAspire()
    {
        var applications = AppHostConfiguration.JavaScriptApplications
            .ToDictionary(application => application.Name, StringComparer.Ordinal);

        Assert.Equal(2, applications.Count);

        var client = applications["portal-client"];
        Assert.Equal("src/Defender.Portal/src/WebUI/ClientApp", client.DirectoryPath);
        Assert.Equal("start:aspire", client.RunScriptName);
        Assert.Equal(47054, client.Port);
        Assert.Equal("/", client.HealthCheckPath);
        Assert.True(client.WaitForPortal);
        Assert.Equal("http://localhost:47053", client.EnvironmentVariables["ASPNETCORE_URLS"]);

        var mcp = applications["portal-mcp"];
        Assert.Equal("src/Defender.Portal.Mcp", mcp.DirectoryPath);
        Assert.Equal("start:aspire", mcp.RunScriptName);
        Assert.Equal(47056, mcp.Port);
        Assert.Equal("/health/ready", mcp.HealthCheckPath);
        Assert.True(mcp.WaitForPortal);
        Assert.Equal("true", mcp.EnvironmentVariables["MCP_ALLOW_INSECURE_LOCAL"]);
        Assert.Equal("http://localhost:47053", mcp.EnvironmentVariables["PORTAL_BASE_URL"]);
        Assert.Equal("http://localhost:47053", AppHostConfiguration.PortalOAuthIssuer);
        Assert.Equal(AppHostConfiguration.PortalOAuthIssuer, mcp.EnvironmentVariables["PORTAL_OAUTH_ISSUER"]);
        Assert.Equal("http://127.0.0.1:47056/mcp", AppHostConfiguration.PortalOAuthMcpResourceUri);
        Assert.Equal("http://127.0.0.1:47056", mcp.EnvironmentVariables["MCP_PUBLIC_URL"]);
        Assert.Equal("http://localhost:47054", mcp.EnvironmentVariables["MCP_ALLOWED_ORIGINS"]);
        Assert.Equal("defender-mcp", mcp.EnvironmentVariables["MCP_AUDIENCE"]);
    }

    [Fact]
    public void LoadSecrets_WhenJwtSecretMissing_GeneratesOneSharedLocalValue()
    {
        var secretsFile = CreateTemporarySecretsFile("Defender_App_SecretsEncryptionKey=test-encryption-key");

        try
        {
            var secrets = AppHostConfiguration.LoadSecrets(
                Path.GetDirectoryName(secretsFile)!,
                secretsFile);
            var jwtSecret = secrets["Defender_App_JwtSecret"];
            var jwtApplications = AppHostConfiguration.Applications
                .Where(application => application.RequiredSecrets?.Contains("Defender_App_JwtSecret") == true)
                .ToArray();

            Assert.Equal(64, jwtSecret.Length);
            Assert.Equal(jwtSecret, Convert.ToHexString(Convert.FromHexString(jwtSecret)));
            Assert.Contains(jwtApplications, application => application.Name == "portal");
            Assert.Contains(jwtApplications, application => application.Name == "travel-calendar");
            Assert.Contains(jwtApplications, application => application.Name == "car-service");
            Assert.All(jwtApplications, application =>
            {
                var secretName = AppHostConfiguration.SecretsFor(application, secrets)
                    .Single(secretName => secretName == "Defender_App_JwtSecret");
                Assert.Equal(jwtSecret, secrets[secretName]);
            });

            var nextSecrets = AppHostConfiguration.LoadSecrets(
                Path.GetDirectoryName(secretsFile)!,
                secretsFile);
            Assert.NotEqual(jwtSecret, nextSecrets["Defender_App_JwtSecret"]);
        }
        finally
        {
            DeleteTemporarySecretsFile(secretsFile);
        }
    }

    [Fact]
    public void LoadSecrets_WhenJwtSecretSupplied_PreservesIt()
    {
        var secretsFile = CreateTemporarySecretsFile(
            "Defender_App_SecretsEncryptionKey=test-encryption-key\nDefender_App_JwtSecret=provided-local-jwt");

        try
        {
            var secrets = AppHostConfiguration.LoadSecrets(
                Path.GetDirectoryName(secretsFile)!,
                secretsFile);

            Assert.Equal("provided-local-jwt", secrets["Defender_App_JwtSecret"]);
        }
        finally
        {
            DeleteTemporarySecretsFile(secretsFile);
        }
    }

    [Fact]
    public void LoadSecrets_WhenTelegramSecretsAreMissing_DoesNotBlockAppHost()
    {
        var secretsFile = CreateTemporarySecretsFile("Defender_App_SecretsEncryptionKey=test-encryption-key");

        try
        {
            var secrets = AppHostConfiguration.LoadSecrets(
                Path.GetDirectoryName(secretsFile)!,
                secretsFile);
            var portal = AppHostConfiguration.Applications.Single(application => application.Name == "portal");
            var portalSecrets = AppHostConfiguration.SecretsFor(portal, secrets);

            Assert.DoesNotContain("Telegram__BotToken", secrets.Keys);
            Assert.DoesNotContain("Telegram__WebhookSecret", secrets.Keys);
            Assert.DoesNotContain("Telegram__BotToken", portalSecrets);
            Assert.DoesNotContain("Telegram__WebhookSecret", portalSecrets);
        }
        finally
        {
            DeleteTemporarySecretsFile(secretsFile);
        }
    }

    [Fact]
    public void SecretsFor_ScopesOptionalValuesToTheirOwningApplication()
    {
        var secrets = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["Defender_App_SecretsEncryptionKey"] = "encryption-key",
            ["Defender_App_JwtSecret"] = "jwt-secret",
            ["Defender_App_HashSalt"] = "identity-only",
            ["Defender_App_EmailApiKey"] = "notification-only",
            ["Telegram__BotToken"] = "telegram-bot-token",
            ["Telegram__WebhookSecret"] = "telegram-webhook-secret"
        };
        var identity = AppHostConfiguration.Applications.Single(application => application.Name == "identity");
        var portal = AppHostConfiguration.Applications.Single(application => application.Name == "portal");
        var identitySecrets = AppHostConfiguration.SecretsFor(identity, secrets);
        var portalSecrets = AppHostConfiguration.SecretsFor(portal, secrets);

        Assert.Contains("Defender_App_HashSalt", identitySecrets);
        Assert.DoesNotContain("Defender_App_EmailApiKey", identitySecrets);
        Assert.Contains("Defender_App_SecretsEncryptionKey", portalSecrets);
        Assert.Contains("Defender_App_JwtSecret", portalSecrets);
        Assert.DoesNotContain("Defender_App_HashSalt", portalSecrets);
        Assert.DoesNotContain("Defender_App_EmailApiKey", portalSecrets);
        Assert.Contains("Telegram__BotToken", portalSecrets);
        Assert.Contains("Telegram__WebhookSecret", portalSecrets);
        Assert.All(
            AppHostConfiguration.Applications.Where(application => application.Name != "portal"),
            application =>
            {
                var scopedSecrets = AppHostConfiguration.SecretsFor(application, secrets);
                Assert.DoesNotContain("Telegram__BotToken", scopedSecrets);
                Assert.DoesNotContain("Telegram__WebhookSecret", scopedSecrets);
            });
    }

    private static string CreateTemporarySecretsFile(string contents)
    {
        var directory = Path.Combine(Path.GetTempPath(), $"apphost-tests-{Guid.NewGuid():N}");
        Directory.CreateDirectory(directory);
        var path = Path.Combine(directory, "secrets.local.list");
        File.WriteAllText(path, contents);
        return path;
    }

    private static void DeleteTemporarySecretsFile(string path) =>
        Directory.Delete(Path.GetDirectoryName(path)!, recursive: true);

    private static Dictionary<string, string> ReadProfile(string filePath, string profileName)
    {
        using var document = System.Text.Json.JsonDocument.Parse(File.ReadAllText(filePath));
        var variables = document.RootElement
            .GetProperty("profiles")
            .GetProperty(profileName)
            .GetProperty("environmentVariables");

        return variables.EnumerateObject().ToDictionary(
            property => property.Name,
            property => property.Value.GetString()!,
            StringComparer.Ordinal);
    }

    private static void AssertDevelopmentEnvironment(IReadOnlyDictionary<string, string> variables)
    {
        Assert.Equal("Development", variables["DOTNET_ENVIRONMENT"]);
        Assert.Equal("Development", variables["ASPNETCORE_ENVIRONMENT"]);
        Assert.Equal("Development", variables["ASPIRE_ENVIRONMENT"]);
    }

    private static string FindRepositoryRoot()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null && !File.Exists(Path.Combine(
            directory.FullName,
            "src",
            "Defender.AppHost",
            "Defender.AppHost.csproj")))
        {
            directory = directory.Parent;
        }

        return directory?.FullName ?? throw new DirectoryNotFoundException("Repository root was not found.");
    }
}
