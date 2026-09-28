using Aspire.Hosting;
using Aspire.Hosting.ApplicationModel;
using Aspire.Hosting.Testing;
using Xunit;

public sealed class AppHostModelTests
{
    [Fact]
    public void AppHost_WhenBuilt_HasStableUserSecretsId()
    {
        var userSecretsId = typeof(Projects.Defender_AppHost).Assembly
            .GetCustomAttributesData()
            .SingleOrDefault(attribute =>
                attribute.AttributeType.FullName == "Microsoft.Extensions.Configuration.UserSecrets.UserSecretsIdAttribute")?
            .ConstructorArguments.SingleOrDefault().Value as string;

        Assert.Equal("8d4dc5b7-1791-4baf-8aca-1b68b9236505", userSecretsId);
    }

    [Fact]
    public void CheckoutHash_WhenPathIsCanonicalized_MatchesPowerShellHashContract()
    {
        var hash = AppHostContainerOwnership.GetCheckoutHash(
            @"C:\CHECKOUT\src\Defender.AppHost\Defender.AppHost.csproj");

        Assert.Equal("30c81e260ce51752345b2dc28d2fea9caf93a66caf7f3b9d987bf53f4319b4e5", hash);
    }

    [Fact]
    public async Task CreateModel_WhenServiceEndpointsAreNotAllocated_DoesNotReadEndpointUrls()
    {
        await WithAppHostAsync(async appHost =>
        {
            Assert.Equal(16, AppHostConfiguration.Applications.Sum(application => application.ServiceUrls?.Count ?? 0));
            Assert.Contains(appHost.Resources, resource => resource.Name == "portal");
            Assert.Contains(appHost.Resources, resource => resource.Name == "identity");
        });
    }

    [Fact]
    public async Task DatabaseResources_WhenModelCreated_UseDefaultSecretPasswordParameters()
    {
        await WithAppHostAsync(appHost =>
        {
            var mongo = Assert.IsType<MongoDBServerResource>(
                appHost.Resources.Single(resource => resource.Name == "mongo"));
            var postgres = Assert.IsType<PostgresServerResource>(
                appHost.Resources.Single(resource => resource.Name == "postgres"));
            var mongoPassword = Assert.IsType<ParameterResource>(mongo.PasswordParameter);
            var postgresPassword = Assert.IsType<ParameterResource>(postgres.PasswordParameter);

            Assert.Equal("mongo-password", mongoPassword.Name);
            Assert.Equal("postgres-password", postgresPassword.Name);
            Assert.True(mongoPassword.Secret);
            Assert.True(postgresPassword.Secret);
            return Task.CompletedTask;
        });
    }

    [Fact]
    public async Task PortalAndMcp_WhenModelCreated_UseMatchingLocalOAuthIssuerAndResource()
    {
        await WithAppHostAsync(async appHost =>
        {
            var portal = appHost.Resources.Single(resource => resource.Name == "portal");
            var environmentVariables = new Dictionary<string, object>(StringComparer.Ordinal);
            var context = new EnvironmentCallbackContext(
                new DistributedApplicationExecutionContext(DistributedApplicationOperation.Run),
                portal,
                environmentVariables,
                CancellationToken.None);

            foreach (var callback in portal.Annotations.OfType<EnvironmentCallbackAnnotation>())
            {
                await callback.Callback(context);
            }

            var mcp = AppHostConfiguration.JavaScriptApplications.Single(application => application.Name == "portal-mcp");
            Assert.Equal(AppHostConfiguration.PortalOAuthIssuer, environmentVariables["PortalOAuth__Issuer"]);
            Assert.Equal(AppHostConfiguration.PortalOAuthMcpResourceUri, environmentVariables["PortalOAuth__McpResourceUri"]);
            Assert.Equal(AppHostConfiguration.PortalOAuthIssuer, mcp.EnvironmentVariables["PORTAL_OAUTH_ISSUER"]);
        });
    }

    [Fact]
    public async Task DatabaseResources_WhenModelCreated_UseFreshVersionedPersistentVolumes()
    {
        await WithAppHostAsync(appHost =>
        {
            var mongo = appHost.Resources.Single(resource => resource.Name == "mongo");
            var postgres = appHost.Resources.Single(resource => resource.Name == "postgres");
            var mongoDataMount = Assert.Single(
                mongo.Annotations.OfType<ContainerMountAnnotation>(),
                mount => mount.Source == AppHostConfiguration.MongoDataVolumeName);
            var postgresDataMount = Assert.Single(
                postgres.Annotations.OfType<ContainerMountAnnotation>(),
                mount => mount.Source == AppHostConfiguration.PostgresDataVolumeName);
            var volumeNames = appHost.Resources
                .SelectMany(resource => resource.Annotations.OfType<ContainerMountAnnotation>())
                .Where(mount => mount.Type == ContainerMountType.Volume)
                .Select(mount => mount.Source)
                .ToArray();

            Assert.Equal(ContainerMountType.Volume, mongoDataMount.Type);
            Assert.Equal(ContainerMountType.Volume, postgresDataMount.Type);
            Assert.Contains("defender-aspire-mongo-data-v3", volumeNames);
            Assert.Contains("defender-aspire-mongo-keyfile-v3", volumeNames);
            Assert.Contains("defender-aspire-postgres-data-v3", volumeNames);
            Assert.DoesNotContain("defender-aspire-mongo-data", volumeNames);
            Assert.DoesNotContain("defender-aspire-mongo-keyfile", volumeNames);
            Assert.DoesNotContain("defender-aspire-postgres-data", volumeNames);
            Assert.DoesNotContain("defender-aspire-mongo-data-v2", volumeNames);
            Assert.DoesNotContain("defender-aspire-mongo-keyfile-v2", volumeNames);
            Assert.DoesNotContain("defender-aspire-postgres-data-v2", volumeNames);
            Assert.Equal(3, new[]
            {
                AppHostConfiguration.MongoDataVolumeName,
                MongoKeyFileInitializer.VolumeName,
                AppHostConfiguration.PostgresDataVolumeName
            }.Distinct(StringComparer.Ordinal).Count());
            return Task.CompletedTask;
        });
    }

    [Fact]
    public async Task MongoKeyFileInitializer_WhenModelCreated_UsesDedicatedNamedVolumeSharedWithMongo()
    {
        await WithAppHostAsync(appHost =>
        {
            var initializer = appHost.Resources.Single(resource => resource.Name == "mongo-keyfile-init");
            var mongo = appHost.Resources.Single(resource => resource.Name == "mongo");
            var initializerMount = Assert.Single(initializer.Annotations.OfType<ContainerMountAnnotation>());
            var mongoKeyFileMount = Assert.Single(
                mongo.Annotations.OfType<ContainerMountAnnotation>(),
                mount => mount.Target == MongoKeyFileInitializer.VolumePath);

            Assert.Equal(ContainerMountType.Volume, initializerMount.Type);
            Assert.Equal(ContainerMountType.Volume, mongoKeyFileMount.Type);
            Assert.Equal(MongoKeyFileInitializer.VolumeName, initializerMount.Source);
            Assert.Equal(initializerMount.Source, mongoKeyFileMount.Source);
            Assert.Equal(MongoKeyFileInitializer.VolumePath, initializerMount.Target);
            Assert.False(initializerMount.IsReadOnly);
            Assert.True(mongoKeyFileMount.IsReadOnly);
            return Task.CompletedTask;
        });
    }

    [Fact]
    public async Task Mongo_WhenModelCreated_UsesKeyFileArgument()
    {
        await WithAppHostAsync(async appHost =>
        {
            var mongo = appHost.Resources.Single(resource => resource.Name == "mongo");
            var arguments = new List<object>();
            var argsAnnotation = Assert.Single(mongo.Annotations.OfType<CommandLineArgsCallbackAnnotation>());
            await argsAnnotation.Callback(new CommandLineArgsCallbackContext(arguments, mongo, CancellationToken.None));

            var keyFileArgumentIndex = arguments.IndexOf("--keyFile");
            Assert.True(keyFileArgumentIndex >= 0, "MongoDB must receive --keyFile when replica-set authorization is enabled.");
            Assert.Equal(MongoKeyFileInitializer.KeyFilePath, arguments[keyFileArgumentIndex + 1]);
        });
    }

    [Fact]
    public async Task Mongo_WhenStarting_WaitsForKeyFileInitializerCompletion()
    {
        await WithAppHostAsync(appHost =>
        {
            var mongo = appHost.Resources.Single(resource => resource.Name == "mongo");
            var keyFileWait = Assert.Single(
                mongo.Annotations.OfType<WaitAnnotation>(),
                wait => wait.Resource.Name == MongoKeyFileInitializer.ResourceName);

            Assert.Equal(WaitType.WaitForCompletion, keyFileWait.WaitType);
            return Task.CompletedTask;
        });
    }

    [Fact]
    public async Task MongoInitializer_WhenModelCreated_WaitsForMongoToStartWithoutHealthGate()
    {
        await WithAppHostAsync(appHost =>
        {
            var mongo = appHost.Resources.Single(resource => resource.Name == "mongo");
            var mongoInitializer = appHost.Resources.Single(resource => resource.Name == "mongo-init");
            var mongoWait = Assert.Single(
                mongoInitializer.Annotations.OfType<WaitAnnotation>(),
                wait => wait.Resource.Name == mongo.Name);

            Assert.Equal(WaitType.WaitUntilStarted, mongoWait.WaitType);
            return Task.CompletedTask;
        });
    }

    [Fact]
    public async Task ContainerResources_WhenModelCreated_HaveCheckoutOwnershipLabels()
    {
        await WithAppHostAsync(async appHost =>
        {
            var repositoryRoot = AppHostConfiguration.FindRepositoryRoot(AppContext.BaseDirectory);
            var projectPath = AppHostContainerOwnership.GetAppHostProjectPath(repositoryRoot);
            var expectedLabels = new[]
            {
                $"{AppHostContainerOwnership.OwnerLabelKey}={AppHostContainerOwnership.OwnerLabelValue}",
                $"{AppHostContainerOwnership.CheckoutHashLabelKey}={AppHostContainerOwnership.GetCheckoutHash(projectPath)}"
            };
            var resourceNames = new[]
            {
                "mongo-keyfile-init",
                "mongo",
                "mongo-init",
                "postgres",
                "kafka",
                "kafka-ui"
            };

            foreach (var resourceName in resourceNames)
            {
                var resource = appHost.Resources.Single(candidate => candidate.Name == resourceName);
                var callback = Assert.Single(resource.Annotations.OfType<ContainerRuntimeArgsCallbackAnnotation>());
                var arguments = new List<object>();
                await callback.Callback(new ContainerRuntimeArgsCallbackContext(arguments, CancellationToken.None));
                var stringArguments = arguments.Select(argument => argument.ToString()).ToArray();

                Assert.Equal(2, stringArguments.Count(argument => argument == "--label"));
                Assert.All(expectedLabels, label => Assert.Contains(label, stringArguments));
            }
        });
    }

    private static async Task WithAppHostAsync(Func<IDistributedApplicationTestingBuilder, Task> action)
    {
        var secretsDirectory = Path.Combine(Path.GetTempPath(), $"apphost-model-tests-{Guid.NewGuid():N}");
        Directory.CreateDirectory(secretsDirectory);
        var secretsPath = Path.Combine(secretsDirectory, "secrets.local.list");
        File.WriteAllText(secretsPath, "Defender_App_SecretsEncryptionKey=test-encryption-key");

        var originalSecretsPath = Environment.GetEnvironmentVariable(AppHostConfiguration.SecretsFileEnvironmentVariable);
        Environment.SetEnvironmentVariable(AppHostConfiguration.SecretsFileEnvironmentVariable, secretsPath);

        try
        {
            await using var appHost = await DistributedApplicationTestingBuilder.CreateAsync<Projects.Defender_AppHost>();
            await action(appHost);
        }
        finally
        {
            Environment.SetEnvironmentVariable(AppHostConfiguration.SecretsFileEnvironmentVariable, originalSecretsPath);
            Directory.Delete(secretsDirectory, recursive: true);
        }
    }
}
