using Aspire.Hosting.ApplicationModel;

var builder = DistributedApplication.CreateBuilder(args);
var repositoryRoot = AppHostConfiguration.FindRepositoryRoot(AppContext.BaseDirectory);
var secrets = AppHostConfiguration.LoadSecrets(
    repositoryRoot,
    Environment.GetEnvironmentVariable(AppHostConfiguration.SecretsFileEnvironmentVariable));

var mongo = builder.AddMongoDB("mongo", port: 27017)
    .WithImageTag("7.0")
    .WithArgs("--replSet", "rs0", "--bind_ip_all", "--port", "27017")
    .WithDataVolume("defender-aspire-mongo-data");

var mongoInit = builder.AddContainer("mongo-init", "mongo", "7.0")
    .WithEntrypoint("bash")
    .WithReference(mongo)
    .WaitFor(mongo)
    .WithEnvironment(context =>
    {
        context.EnvironmentVariables["MONGO_INITDB_ROOT_USERNAME"] = mongo.Resource.UserNameReference;
        context.EnvironmentVariables["MONGO_INITDB_ROOT_PASSWORD"] = mongo.Resource.PasswordParameter!;
    })
    .WithArgs("-ec", MongoReplicaSetInitializer.Command)
    .ExcludeFromManifest();

var postgres = builder.AddPostgres("postgres")
    .WithImageTag("16")
    .WithDataVolume("defender-aspire-postgres-data");
var cacheDatabase = postgres.AddDatabase("cache-database", databaseName: "cache_database");
var kafka = builder.AddKafka("kafka").WithKafkaUI();

var parameters = new Dictionary<string, IResourceBuilder<ParameterResource>>(StringComparer.Ordinal);
foreach (var secretName in AppHostConfiguration.AllSecretNames)
{
    if (secrets.TryGetValue(secretName, out var secretValue))
    {
        var parameterName = "secret-" + secretName
            .Replace("Defender_App_", string.Empty, StringComparison.Ordinal)
            .Replace('_', '-')
            .ToLowerInvariant();
        parameters.Add(secretName, builder.AddParameter(parameterName, () => secretValue, secret: true));
    }
}

var projectResources = new Dictionary<string, IResourceBuilder<ProjectResource>>(StringComparer.Ordinal);
foreach (var application in AppHostConfiguration.Applications)
{
    var projectPath = Path.GetFullPath(Path.Combine(repositoryRoot, application.ProjectPath));
    if (!File.Exists(projectPath))
    {
        throw new FileNotFoundException($"Project for Aspire resource '{application.Name}' was not found.", projectPath);
    }

    var resource = builder.AddProject(application.Name, projectPath)
        .WithHttpEndpoint(port: application.Port, targetPort: application.Port, name: "http", isProxied: false)
        .WithEnvironment("ASPNETCORE_ENVIRONMENT", "Local")
        .WithEnvironment(
            AppHostConfiguration.MongoConnectionStringKey,
            ReferenceExpression.Create($"{mongo.Resource.ConnectionStringExpression}&replicaSet=rs0"))
        .WaitForCompletion(mongoInit);

    if (application.HealthCheckPath is not null)
    {
        resource = resource.WithHttpHealthCheck(application.HealthCheckPath);
    }

    if (application.UsesPostgres)
    {
        resource = resource
            .WithEnvironment(AppHostConfiguration.CacheConnectionStringKey, cacheDatabase.Resource.ConnectionStringExpression)
            .WaitFor(cacheDatabase);
    }

    if (application.UsesKafka)
    {
        resource = resource
            .WithEnvironment(AppHostConfiguration.KafkaBootstrapServersKey, kafka.Resource.ConnectionStringExpression)
            .WaitFor(kafka);
    }

    foreach (var secretName in AppHostConfiguration.SecretsFor(application, secrets))
    {
        resource = resource.WithEnvironment(secretName, parameters[secretName]);
    }

    projectResources.Add(application.Name, resource);
}

foreach (var application in AppHostConfiguration.Applications)
{
    var resource = projectResources[application.Name];
    foreach (var serviceUrl in application.ServiceUrls ?? [])
    {
        resource.WithEnvironment(
            serviceUrl.ConfigurationKey,
            projectResources[serviceUrl.TargetApplication].GetEndpoint("http").Url);
    }
}

var portalResource = projectResources["portal"];
foreach (var application in AppHostConfiguration.JavaScriptApplications)
{
    var applicationDirectory = Path.GetFullPath(Path.Combine(repositoryRoot, application.DirectoryPath));
    if (!Directory.Exists(applicationDirectory))
    {
        throw new DirectoryNotFoundException(
            $"Directory for Aspire JavaScript resource '{application.Name}' was not found.");
    }

    var resource = builder.AddJavaScriptApp(
            application.Name,
            applicationDirectory,
            application.RunScriptName)
        .WithHttpEndpoint(port: application.Port, env: "PORT");

    foreach (var environmentVariable in application.EnvironmentVariables)
    {
        resource.WithEnvironment(environmentVariable.Key, environmentVariable.Value);
    }

    if (application.HealthCheckPath is not null)
    {
        resource.WithHttpHealthCheck(application.HealthCheckPath);
    }

    if (application.WaitForPortal)
    {
        resource.WaitFor(portalResource);
    }
}

builder.Build().Run();
