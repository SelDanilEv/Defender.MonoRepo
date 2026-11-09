using Defender.ExchangeService.Application;
using Defender.ExchangeService.Infrastructure;
using Defender.ExchangeService.WebApi.Http;
using Microsoft.Extensions.Hosting;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);

if (args.Any(argument => argument is "migrate" or "--migrate"))
{
    await using var dataSource = CreateDataSource(builder.Configuration);
    await ExchangeMigrator.MigrateAsync(
        dataSource,
        builder.Configuration["Exchange:RuntimeRole"],
        CancellationToken.None);
    return;
}

builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = TransferEndpoints.MaximumRequestBodyBytes;
});
builder.Services.Configure<HostOptions>(options => options.ShutdownTimeout = TimeSpan.FromSeconds(75));
builder.Services.AddSingleton<NpgsqlDataSource>(serviceProvider =>
    CreateDataSource(serviceProvider.GetRequiredService<IConfiguration>()));
builder.Services.AddSingleton<ITransferStore, PostgresTransferStore>();
builder.Services.AddHostedService<TransferCleanupService>();

var app = builder.Build();

app.Use(async (context, next) =>
{
    context.Response.Headers["Cache-Control"] = "no-store";
    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    await next();
});

var webRoot = app.Environment.WebRootPath ?? Path.Combine(app.Environment.ContentRootPath, "wwwroot");
app.MapGet("/", () => Results.File(Path.Combine(webRoot, "index.html"), "text/html; charset=utf-8"));
app.MapGet("/assets/site.css", () => Results.File(Path.Combine(webRoot, "assets", "site.css"), "text/css; charset=utf-8"));
app.MapGet("/assets/site.js", () => Results.File(Path.Combine(webRoot, "assets", "site.js"), "text/javascript; charset=utf-8"));
app.MapGet("/assets/icon.svg", () => Results.File(Path.Combine(webRoot, "assets", "icon.svg"), "image/svg+xml"));
app.MapTransferEndpoints();

await app.RunAsync();

static NpgsqlDataSource CreateDataSource(IConfiguration configuration)
{
    var connectionString = configuration.GetConnectionString("Exchange");
    if (string.IsNullOrWhiteSpace(connectionString))
    {
        throw new InvalidOperationException("ConnectionStrings:Exchange is required.");
    }

    var connection = new NpgsqlConnectionStringBuilder(connectionString)
    {
        Pooling = true,
        MaxPoolSize = 5,
        GssEncryptionMode = GssEncryptionMode.Disable,
    };
    return new NpgsqlDataSourceBuilder(connection.ConnectionString).Build();
}

public partial class Program { }
