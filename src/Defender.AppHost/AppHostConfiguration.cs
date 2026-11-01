using System.Collections.ObjectModel;
using System.Security.Cryptography;

internal sealed record ServiceUrlBinding(string ConfigurationKey, string TargetApplication);

internal sealed record ApplicationDefinition(
    string Name,
    string ProjectPath,
    int Port,
    bool UsesPostgres = false,
    bool UsesKafka = false,
    IReadOnlyList<string>? RequiredSecrets = null,
    IReadOnlyList<string>? OptionalSecrets = null,
    IReadOnlyList<ServiceUrlBinding>? ServiceUrls = null,
    string? HealthCheckPath = null)
{
    public IReadOnlyList<string> WaitForResources
    {
        get
        {
            var resources = new List<string> { "mongo-init" };
            if (UsesPostgres)
            {
                resources.Add("cache-database");
            }

            if (UsesKafka)
            {
                resources.Add("kafka");
            }

            return resources;
        }
    }
}

internal sealed record JavaScriptApplicationDefinition(
    string Name,
    string DirectoryPath,
    string RunScriptName,
    int Port,
    IReadOnlyDictionary<string, string> EnvironmentVariables,
    string? HealthCheckPath = null,
    bool WaitForPortal = false);

internal static class AppHostConfiguration
{
    public const string MongoDataVolumeName = "defender-aspire-mongo-data-v3";
    public const string PostgresDataVolumeName = "defender-aspire-postgres-data-v3";
    public const string SecretsFileEnvironmentVariable = "DEFENDER_LOCAL_SECRETS_FILE";
    public const string MongoConnectionStringKey = "Defender_App_MongoDBConnectionString";
    public const string CacheConnectionStringKey = "Defender_App_DistributedCacheConnectionString";
    public const string KafkaBootstrapServersKey = "KafkaOptions__BootstrapServers";
    public const string PortalHealthCheckPath = "/health/ready";
    public const string PortalLocalBaseUrl = "http://localhost:47053";
    public const string PortalMcpLocalPublicUrl = "http://127.0.0.1:47056";
    public const string PortalOAuthIssuer = PortalLocalBaseUrl;
    public const string PortalOAuthMcpResourceUri = PortalMcpLocalPublicUrl + "/mcp";
    private const string JwtSecretName = "Defender_App_JwtSecret";
    private static readonly string[] SharedRequiredSecrets = ["Defender_App_SecretsEncryptionKey"];

    public static void EnsureDevelopmentEnvironment(string? environmentName)
    {
        if (!string.Equals(environmentName, "Development", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                "The Aspire AppHost requires the Development environment so database passwords persist in User Secrets. " +
                "Use the Development launch profile or set DOTNET_ENVIRONMENT=Development before starting the AppHost.");
        }
    }

    public static IReadOnlyList<string> AllSecretNames =>
        SharedRequiredSecrets
            .Concat(Applications.SelectMany(application => application.RequiredSecrets ?? []))
            .Concat(Applications.SelectMany(application => application.OptionalSecrets ?? []))
            .Distinct(StringComparer.Ordinal)
            .ToArray();

    public static string CreateAspireParameterName(string secretName)
    {
        var parameterSuffix = secretName.StartsWith("Defender_App_", StringComparison.Ordinal)
            ? secretName["Defender_App_".Length..]
            : secretName;
        var segments = parameterSuffix.Split(['_', '-'], StringSplitOptions.RemoveEmptyEntries);

        return "secret-" + string.Join("-", segments).ToLowerInvariant();
    }

    public static IReadOnlyList<ApplicationDefinition> Applications { get; } =
    [
        new("portal", "src/Defender.Portal/src/WebUI/WebUI.csproj", 47053,
            UsesPostgres: true,
            RequiredSecrets: ["Defender_App_JwtSecret"],
            OptionalSecrets: ["Telegram__BotToken", "Telegram__WebhookSecret"],
            HealthCheckPath: PortalHealthCheckPath,
            ServiceUrls:
            [
                new("IdentityOptions__Url", "identity"),
                new("UserManagementOptions__Url", "user-management"),
                new("WalletOptions__Url", "wallet"),
                new("RiskGamesOptions__Url", "risk-games"),
                new("BudgetTrackerOptions__Url", "budget-tracker"),
                new("PersonalFoodAdvisorOptions__Url", "personal-food-advisor"),
                new("HealthCareOptions__Url", "health-care"),
                new("TravelCalendarOptions__Url", "travel-calendar"),
                new("CarServiceOptions__Url", "car-service")
            ]),
        new("identity", "src/Defender.IdentityService/src/WebApi/WebApi.csproj", 47050,
            RequiredSecrets: ["Defender_App_JwtSecret"],
            OptionalSecrets: ["Defender_App_HashSalt"],
            ServiceUrls: [new("UserManagementOptions__Url", "user-management"), new("NotificationOptions__Url", "notification")]),
        new("user-management", "src/Defender.UserManagementService/src/WebApi/WebApi.csproj", 47051,
            RequiredSecrets: ["Defender_App_JwtSecret"],
            ServiceUrls: [new("IdentityOptions__Url", "identity")]),
        new("notification", "src/Defender.NotificationService/src/WebApi/WebApi.csproj", 47052,
            RequiredSecrets: ["Defender_App_JwtSecret"],
            OptionalSecrets: ["Defender_App_EmailApiKey"]),
        new("job-scheduler", "src/Defender.JobSchedulerService/src/WebApi/WebApi.csproj", 47057,
            UsesKafka: true,
            RequiredSecrets: ["Defender_App_JwtSecret"]),
        new("wallet", "src/Defender.WalletService/src/WebApi/WebApi.csproj", 47058,
            UsesPostgres: true,
            UsesKafka: true,
            RequiredSecrets: ["Defender_App_JwtSecret"]),
        new("general-testing", "src/Defender.GeneralTestingService/src/WebApi/WebApi.csproj", 47059,
            RequiredSecrets: ["Defender_App_JwtSecret"],
            OptionalSecrets: ["Defender_App_Testing_Email", "Defender_App_Testing_Password", "Defender_App_Testing_TransferWalletNumber"],
            ServiceUrls: [new("PortalApiOptions__Url", "portal")]),
        new("risk-games", "src/Defender.RiskGamesService/src/WebApi/WebApi.csproj", 47060,
            UsesKafka: true,
            RequiredSecrets: ["Defender_App_JwtSecret"],
            ServiceUrls: [new("WalletOptions__Url", "wallet")]),
        new("budget-tracker", "src/Defender.BudgetTracker/src/WebApi/WebApi.csproj", 47061,
            RequiredSecrets: ["Defender_App_JwtSecret"],
            OptionalSecrets: ["Defender_App_ExchangeRatesApiAccessKey"]),
        new("personal-food-advisor", "src/Defender.PersonalFoodAdvisor/src/WebApi/WebApi.csproj", 47062,
            UsesKafka: true,
            RequiredSecrets: ["Defender_App_JwtSecret"],
            OptionalSecrets: ["Defender_App_GeminiApiKey", "Defender_App_HuggingFaceApiKey"],
            ServiceUrls: [new("ServiceOptions__Url", "identity")]),
        new("health-care", "src/Defender.HealthCareService/src/WebApi/WebApi.csproj", 47063,
            RequiredSecrets: ["Defender_App_JwtSecret"],
            ServiceUrls: [new("ServiceOptions__Url", "identity")]),
        new("travel-calendar", "src/Defender.TravelCalendarService/src/WebApi/WebApi.csproj", 47064,
            UsesPostgres: true,
            RequiredSecrets: ["Defender_App_JwtSecret"]),
        new("car-service", "src/Defender.CarService/src/WebApi/Defender.CarService.WebApi.csproj", 47065,
            RequiredSecrets: ["Defender_App_JwtSecret"])
    ];

    public static IReadOnlyList<JavaScriptApplicationDefinition> JavaScriptApplications { get; } =
    [
        new(
            "portal-client",
            "src/Defender.Portal/src/WebUI/ClientApp",
            "start:aspire",
            47054,
            new ReadOnlyDictionary<string, string>(new Dictionary<string, string>(StringComparer.Ordinal)
            {
                ["ASPNETCORE_URLS"] = "http://localhost:47053"
            }),
            HealthCheckPath: "/",
            WaitForPortal: true),
        new(
            "portal-mcp",
            "src/Defender.Portal.Mcp",
            "start:aspire",
            47056,
            new ReadOnlyDictionary<string, string>(new Dictionary<string, string>(StringComparer.Ordinal)
            {
                ["MCP_ALLOW_INSECURE_LOCAL"] = "true",
                ["PORTAL_BASE_URL"] = PortalLocalBaseUrl,
                ["PORTAL_OAUTH_ISSUER"] = PortalOAuthIssuer,
                ["MCP_PUBLIC_URL"] = PortalMcpLocalPublicUrl,
                ["MCP_ALLOWED_ORIGINS"] = "http://localhost:47054",
                ["MCP_AUDIENCE"] = "defender-mcp"
            }),
            HealthCheckPath: "/health/ready",
            WaitForPortal: true)
    ];

    public static IReadOnlyDictionary<string, string> ParseSecrets(string contents)
    {
        var secrets = new Dictionary<string, string>(StringComparer.Ordinal);
        var lineNumber = 0;

        foreach (var rawLine in contents.Split(['\r', '\n'], StringSplitOptions.None))
        {
            lineNumber++;
            var line = rawLine.Trim();

            if (line.Length == 0 || line.StartsWith('#'))
            {
                continue;
            }

            var separatorIndex = line.IndexOf('=');
            if (separatorIndex <= 0)
            {
                throw new InvalidDataException($"Local secrets file has an invalid entry at line {lineNumber}.");
            }

            var key = line[..separatorIndex].Trim();
            var value = line[(separatorIndex + 1)..].Trim();
            if (!AllSecretNames.Contains(key, StringComparer.Ordinal))
            {
                continue;
            }

            if (value.Length >= 2 && value[0] == value[^1] && value[0] is '\'' or '"')
            {
                value = value[1..^1];
            }

            if (value.Length == 0)
            {
                throw new InvalidDataException($"Local secrets file has an empty value for {key}.");
            }

            secrets[key] = value;
        }

        return new ReadOnlyDictionary<string, string>(secrets);
    }

    public static string? ResolveSecretsFile(string repositoryRoot, string? overridePath)
    {
        if (!string.IsNullOrWhiteSpace(overridePath))
        {
            if (!Path.IsPathRooted(overridePath))
            {
                throw new InvalidOperationException($"{SecretsFileEnvironmentVariable} must be an absolute path.");
            }

            var fullOverridePath = Path.GetFullPath(overridePath);
            if (!File.Exists(fullOverridePath))
            {
                throw new FileNotFoundException($"The local secrets file configured by {SecretsFileEnvironmentVariable} does not exist.");
            }

            return fullOverridePath;
        }

        var defaultPath = Path.Combine(repositoryRoot, "secrets", "secrets.local.list");
        return File.Exists(defaultPath) ? defaultPath : null;
    }

    public static IReadOnlyDictionary<string, string> LoadSecrets(string repositoryRoot, string? overridePath)
    {
        var filePath = ResolveSecretsFile(repositoryRoot, overridePath);
        var values = filePath is null
            ? new Dictionary<string, string>(StringComparer.Ordinal)
            : new Dictionary<string, string>(ParseSecrets(File.ReadAllText(filePath)), StringComparer.Ordinal);

        if (!values.ContainsKey(JwtSecretName))
        {
            values.Add(JwtSecretName, Convert.ToHexString(RandomNumberGenerator.GetBytes(32)));
        }

        ValidateRequiredSecrets(values);

        return new ReadOnlyDictionary<string, string>(values);
    }

    public static void ValidateRequiredSecrets(IReadOnlyDictionary<string, string> values)
    {
        var missingRequiredSecrets = SharedRequiredSecrets
            .Concat(Applications.SelectMany(application => application.RequiredSecrets ?? []))
            .Distinct(StringComparer.Ordinal)
            .Where(key => !values.ContainsKey(key))
            .ToArray();

        if (missingRequiredSecrets.Length > 0)
        {
            var missingKeys = string.Join(", ", missingRequiredSecrets);
            throw new InvalidOperationException(
                $"Required local secrets are missing: {missingKeys}. Configure a local secrets file with {SecretsFileEnvironmentVariable}.");
        }
    }

    public static IReadOnlyList<string> SecretsFor(ApplicationDefinition application, IReadOnlyDictionary<string, string> availableSecrets) =>
        SharedRequiredSecrets
        .Concat(application.RequiredSecrets ?? [])
        .Concat(application.OptionalSecrets ?? [])
        .Where(availableSecrets.ContainsKey)
        .Distinct(StringComparer.Ordinal)
        .ToArray();

    public static string FindRepositoryRoot(string startingPath)
    {
        var directory = new DirectoryInfo(startingPath);
        while (directory is not null)
        {
            var appHostProjectPath = Path.Combine(directory.FullName, "src", "Defender.AppHost", "Defender.AppHost.csproj");
            if (File.Exists(appHostProjectPath))
            {
                return directory.FullName;
            }

            directory = directory.Parent;
        }

        throw new DirectoryNotFoundException("Could not find the Defender repository root from the AppHost runtime directory.");
    }
}
