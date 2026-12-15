using System.IO.Compression;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Defender.ExchangeService.Application;
using Defender.ExchangeService.WebApi.Http;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Defender.ExchangeService.Tests.Http;

public sealed class TransferHttpApiTests
{
    private static readonly DateTimeOffset ExpiresAt = new(2026, 11, 9, 15, 30, 0, TimeSpan.Zero);

    [Fact]
    public async Task CreateBundle_WhenFilesAndMessageArePresent_StoresZipWithTrimmedMessage()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        using var form = CreateBundle("  hello ż  ");
        form.Add(new ByteArrayContent([1]), "file", "../report.txt");
        form.Add(new ByteArrayContent([2]), "file", "REPORT.txt");

        using var response = await client.PostAsync("/api/transfers", form);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var upload = Assert.IsType<TransferUpload>(factory.Store.LastUpload);
        Assert.Equal(TransferKind.File, upload.Kind);
        Assert.EndsWith(".zip", upload.FileName);
        using var zip = new ZipArchive(new MemoryStream(upload.Payload));
        Assert.Equal(3, zip.Entries.Count);
        Assert.Equal(3, zip.Entries.Select(entry => entry.Name).Distinct(StringComparer.OrdinalIgnoreCase).Count());
        Assert.All(zip.Entries, entry => Assert.Equal(entry.Name, entry.FullName));
        var message = Assert.Single(zip.Entries, entry => entry.Name.StartsWith("message_", StringComparison.Ordinal));
        Assert.Matches(@"^message_\d{8}_\d{6}\.txt$", message.Name);
        using var reader = new StreamReader(message.Open());
        Assert.Equal("hello ż", await reader.ReadToEndAsync());
        using var first = zip.Entries.Single(entry => entry.Name == "report.txt").Open();
        using var second = zip.Entries.Single(entry => entry.Name == "REPORT (2).txt").Open();
        Assert.Equal(1, first.ReadByte());
        Assert.Equal(2, second.ReadByte());
    }

    [Theory]
    [InlineData(0, "  hello  ", TransferKind.Text, null)]
    [InlineData(1, "  ", TransferKind.File, "report0.txt")]
    [InlineData(2, "  ", TransferKind.File, null)]
    [InlineData(1, " hello ", TransferKind.File, null)]
    public async Task CreateBundle_WhenContentVaries_UsesExpectedTransferFormat(
        int fileCount, string message, TransferKind kind, string? fileName)
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        using var form = CreateBundle(message);
        for (var index = 0; index < fileCount; index++)
        {
            form.Add(new ByteArrayContent([42]), "file", $"report{index}.txt");
        }

        using var response = await client.PostAsync("/api/transfers", form);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var upload = Assert.IsType<TransferUpload>(factory.Store.LastUpload);
        Assert.Equal(kind, upload.Kind);
        if (fileCount == 0)
        {
            Assert.Null(upload.FileName);
            Assert.Equal("hello", Encoding.UTF8.GetString(upload.Payload));
        }
        else if (fileName is not null)
        {
            Assert.Equal(fileName, upload.FileName);
            Assert.Equal(new byte[] { 42 }, upload.Payload);
        }
        else
        {
            using var zip = new ZipArchive(new MemoryStream(upload.Payload));
            Assert.Equal(2, zip.Entries.Count);
            Assert.Equal(fileCount == 1, zip.Entries.Any(entry => entry.Name.StartsWith("message_", StringComparison.Ordinal)));
        }
    }

    [Theory]
    [InlineData(26_214_400)]
    [InlineData(26_214_401)]
    public async Task CreateBundle_WhenZipOrRawTotalExceedsLimit_Returns413(int bytes)
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        using var form = CreateBundle("x");
        var payload = new byte[bytes - 1];
        new Random(42).NextBytes(payload);
        form.Add(new ByteArrayContent(payload), "file", "random.bin");

        using var response = await client.PostAsync("/api/transfers", form);

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
        Assert.Equal(0, factory.Store.CreateCalls);
    }

    [Fact]
    public async Task CreateBundle_WhenMessageIsBlankAndFilesAreMissing_Returns400()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        using var form = CreateBundle("  ");

        using var response = await client.PostAsync("/api/transfers", form);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, factory.Store.CreateCalls);
    }

    private static MultipartFormDataContent CreateBundle(string message)
    {
        var form = new MultipartFormDataContent();
        form.Add(new StringContent("bundle"), "kind");
        form.Add(new StringContent(message), "message");
        return form;
    }

    [Fact]
    public async Task HomeAndAssets_ReturnOnlyLocalPageResources()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        using var page = await client.GetAsync("/");
        using var styles = await client.GetAsync("/assets/site.css");
        using var script = await client.GetAsync("/assets/site.js");
        using var unknown = await client.GetAsync("/not-a-page");

        Assert.Equal(HttpStatusCode.OK, page.StatusCode);
        Assert.Equal(HttpStatusCode.OK, styles.StatusCode);
        Assert.Equal(HttpStatusCode.OK, script.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
        Assert.Contains("Receive", await page.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Equal("no-store", page.Headers.CacheControl?.ToString());
    }

    [Fact]
    public async Task GetIcon_WhenRequested_ReturnsSvg()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/assets/icon.svg");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("image/svg+xml", response.Content.Headers.ContentType?.MediaType);
        Assert.Contains("<svg", await response.Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task CreateText_WhenOptionalFieldsAreMissing_UsesSingleUseAndFifteenMinutes()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        factory.Store.CreateResult = TransferCreateResult.Created("0042", ExpiresAt);

        using var response = await client.SendAsync(CreateTextRequest(Encoding.UTF8.GetBytes("hello")));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("0042", document.RootElement.GetProperty("code").GetString());
        Assert.Equal("2026-11-09T15:30:00+00:00", document.RootElement.GetProperty("expiresAt").GetString());
        var upload = Assert.IsType<TransferUpload>(factory.Store.LastUpload);
        Assert.Equal(TransferKind.Text, upload.Kind);
        Assert.Null(upload.FileName);
        Assert.Equal(TransferMode.SingleUse, upload.Mode);
        Assert.Equal(TimeSpan.FromMinutes(15), upload.TimeToLive);
        Assert.Equal("hello", Encoding.UTF8.GetString(upload.Payload));
    }

    [Fact]
    public async Task CreateFile_WhenFilenameContainsPath_ReturnsAndStoresSafeFilename()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        factory.Store.CreateResult = TransferCreateResult.Created("0900", ExpiresAt);
        using var request = CreateFileRequest([1, 2, 3], "..\\folder\\report.txt", mode: "multi", ttlMinutes: "1440");

        using var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var upload = Assert.IsType<TransferUpload>(factory.Store.LastUpload);
        Assert.Equal(TransferKind.File, upload.Kind);
        Assert.Equal("report.txt", upload.FileName);
        Assert.Equal(TransferMode.MultiUse, upload.Mode);
        Assert.Equal(TimeSpan.FromMinutes(1440), upload.TimeToLive);
        Assert.Equal([1, 2, 3], upload.Payload);
    }

    [Fact]
    public async Task CreateText_WhenTtlIsOneMinute_AcceptsInclusiveLowerBound()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        using var content = CreateTextForm([1], ttlMinutes: "1");

        using var response = await client.PostAsync("/api/transfers", content);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal(TimeSpan.FromMinutes(1), factory.Store.LastUpload?.TimeToLive);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task CreateText_WhenPayloadHasExactlyMaximumBytes_AcceptsPayload(bool omitContentLength)
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        factory.Store.CreateResult = TransferCreateResult.Created("0001", ExpiresAt);
        var payload = Enumerable.Repeat((byte)'a', 26_214_400).ToArray();
        using var request = CreateTextRequest(payload);
        using var response = await SendAsync(client, request, omitContentLength);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal(26_214_400, factory.Store.LastUpload?.Payload.Length);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task CreateText_WhenPayloadExceedsMaximumBytes_Returns413(bool omitContentLength)
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        var payload = Enumerable.Repeat((byte)'a', 26_214_401).ToArray();
        using var request = CreateTextRequest(payload);
        using var response = await SendAsync(client, request, omitContentLength);

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
        Assert.Equal(0, factory.Store.CreateCalls);
    }

    [Fact]
    public async Task CreateText_WhenPayloadExceedsMaximum_ReturnsJsonErrorWithExplanation()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        using var request = CreateTextRequest(new byte[26_214_401]);

        using var response = await client.SendAsync(request);
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
        Assert.Contains("\"error\":\"payload_too_large\"", body);
        Assert.Contains("25 MB", body);
    }

    [Fact]
    public async Task CreateText_WhenTtlExceedsOneDay_ReturnsJsonErrorWithExplanation()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        factory.Store.CreateResult = TransferCreateResult.Created("0001", ExpiresAt);
        using var content = CreateTextForm([1], ttlMinutes: "1441");

        using var response = await client.PostAsync("/api/transfers", content);
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("\"error\":\"ttl_out_of_range\"", body);
    }

    [Fact]
    public async Task CreateText_WhenMultipartEnvelopeExceedsLimit_Returns413()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        using var content = CreateTextForm([1], mode: new string('m', 70_000));

        using var response = await client.PostAsync("/api/transfers", content);

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
        Assert.Equal(0, factory.Store.CreateCalls);
    }

    [Fact]
    public async Task CreateText_WhenUtf8IsInvalid_Returns400WithoutStoring()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        using var response = await client.SendAsync(CreateTextRequest([0xC3, 0x28]));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, factory.Store.CreateCalls);
    }

    [Fact]
    public async Task CreateText_WhenPayloadIsDuplicated_Returns400WithoutStoring()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        using var content = CreateTextForm([1]);
        content.Add(new StringContent("second"), "payload");

        using var response = await client.PostAsync("/api/transfers", content);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, factory.Store.CreateCalls);
    }

    [Fact]
    public async Task CreateText_WhenMultipartIsMalformed_Returns400WithoutStoring()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/transfers")
        {
            Content = new StringContent("broken", Encoding.UTF8, "multipart/form-data"),
        };
        request.Content.Headers.ContentType!.Parameters.Add(new System.Net.Http.Headers.NameValueHeaderValue("boundary", "missing"));

        using var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, factory.Store.CreateCalls);
    }

    [Theory]
    [InlineData("other", "single", "15")]
    [InlineData("text", "repeat", "15")]
    [InlineData("text", "single", "0")]
    [InlineData("text", "single", "1441")]
    [InlineData("text", "single", "1.5")]
    public async Task CreateText_WhenMetadataIsInvalid_Returns400(string kind, string mode, string ttlMinutes)
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        using var content = CreateTextForm([1], kind, mode, ttlMinutes);

        using var response = await client.PostAsync("/api/transfers", content);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, factory.Store.CreateCalls);
    }

    [Theory]
    [InlineData(TransferCreateRejection.ReservedCodeLimit, HttpStatusCode.ServiceUnavailable)]
    [InlineData(TransferCreateRejection.ReservedPayloadLimit, HttpStatusCode.ServiceUnavailable)]
    [InlineData(TransferCreateRejection.AcceptedPayloadLimit, HttpStatusCode.TooManyRequests)]
    public async Task CreateText_WhenStoreRejects_ReturnsMappedStatus(
        TransferCreateRejection rejection,
        HttpStatusCode expectedStatus)
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        factory.Store.CreateResult = TransferCreateResult.Rejected(rejection);

        using var response = await client.SendAsync(CreateTextRequest([1]));

        Assert.Equal(expectedStatus, response.StatusCode);
        Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
    }

    [Fact]
    public async Task RedeemText_WhenStoreReturnsText_PreservesUtf8AndSetsSafeHeaders()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        factory.Store.Payload = new TransferPayload(TransferKind.Text, null, Encoding.UTF8.GetBytes("first\nsecond ą"));

        using var response = await client.PostAsJsonAsync("/api/transfers/redeem", new { code = "0000" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.StartsWith("text/plain", response.Content.Headers.ContentType?.ToString(), StringComparison.OrdinalIgnoreCase);
        Assert.Equal("first\nsecond ą", await response.Content.ReadAsStringAsync());
        Assert.Equal("0000", factory.Store.LastRedeemedCode);
        Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
    }

    [Fact]
    public async Task RedeemFile_WhenFilenameIsHostile_ReturnsSafeAttachmentName()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        factory.Store.Payload = new TransferPayload(TransferKind.File, "..\\folder\\report.txt", [9, 8, 7]);

        using var response = await client.PostAsJsonAsync("/api/transfers/redeem", new { code = "1234" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("application/octet-stream", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(new byte[] { 9, 8, 7 }, await response.Content.ReadAsByteArrayAsync());
        var name = response.Content.Headers.ContentDisposition?.FileNameStar
            ?? response.Content.Headers.ContentDisposition?.FileName?.Trim('"');
        Assert.Equal("report.txt", name);
        Assert.Contains("attachment", response.Content.Headers.ContentDisposition?.DispositionType, StringComparison.OrdinalIgnoreCase);
        Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
    }

    [Theory]
    [InlineData("0000")]
    [InlineData("9999")]
    public async Task Redeem_WhenStoreHasNoActiveTransfer_ReturnsSameNotFound(string code)
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync("/api/transfers/redeem", new { code });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal(code, factory.Store.LastRedeemedCode);
        Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
    }

    [Theory]
    [InlineData("123")]
    [InlineData("１２３４")]
    [InlineData("١٢٣٤")]
    [InlineData("12a4")]
    public async Task Redeem_WhenCodeIsNotFourAsciiDigits_Returns400(string code)
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync("/api/transfers/redeem", new { code });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, factory.Store.RedeemCalls);
    }

    [Fact]
    public async Task Redeem_WhenCodePropertyIsDuplicated_Returns400()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        using var response = await client.PostAsync(
            "/api/transfers/redeem",
            new StringContent("{\"code\":\"1234\",\"code\":\"0000\"}", Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, factory.Store.RedeemCalls);
    }

    [Fact]
    public async Task Redeem_WhenJsonIsMalformed_Returns400()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        using var response = await client.PostAsync(
            "/api/transfers/redeem",
            new StringContent("{\"code\":", Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, factory.Store.RedeemCalls);
    }

    [Fact]
    public async Task Health_WhenStoreIsReady_ReturnsReadyAndLive()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();

        using var ready = await client.GetAsync("/health/ready");
        using var live = await client.GetAsync("/health/live");

        Assert.Equal(HttpStatusCode.OK, ready.StatusCode);
        Assert.Equal(HttpStatusCode.OK, live.StatusCode);
        Assert.Equal(1, factory.Store.HealthCalls);
    }

    [Fact]
    public async Task Health_WhenStoreIsUnavailable_Returns503ReadyAndLiveRemainsHealthy()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        factory.Store.IsHealthy = false;

        using var ready = await client.GetAsync("/health/ready");
        using var live = await client.GetAsync("/health/live");

        Assert.Equal(HttpStatusCode.ServiceUnavailable, ready.StatusCode);
        Assert.Equal(HttpStatusCode.OK, live.StatusCode);
    }

    [Fact]
    public Task Host_ShutdownTimeout_IsAtMostSeventyFiveSeconds()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();

        var options = factory.Services.GetRequiredService<Microsoft.Extensions.Options.IOptions<Microsoft.Extensions.Hosting.HostOptions>>();

        Assert.True(options.Value.ShutdownTimeout <= TimeSpan.FromSeconds(75));
        return Task.CompletedTask;
    }

    [Fact]
    public async Task RedeemResponse_WhenBodyWriteIsBlocked_HoldsPermitUntilWriteCompletes()
    {
        using var permit = new SemaphoreSlim(1, 1);
        Assert.True(permit.Wait(0));
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
        var responseBody = new BlockingWriteStream();
        var context = new DefaultHttpContext();
        context.Response.Body = responseBody;
        var result = new TransferEndpoints.ResponsePermitResult(new BlockingWriteResult(), permit, timeout);

        var execution = result.ExecuteAsync(context);
        await responseBody.WriteStarted.Task.WaitAsync(TimeSpan.FromSeconds(5));

        Assert.False(permit.Wait(0));
        responseBody.AllowWrite.TrySetResult();
        await execution;
        Assert.True(permit.Wait(0));
        permit.Release();
    }

    [Fact]
    public async Task Create_WhenTwoUploadsAreActive_RejectsThirdWithoutQueueing()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var started = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        factory.Store.CreateHandler = async (_, cancellationToken) =>
        {
            if (factory.Store.IncrementStarted() == 2)
            {
                started.TrySetResult();
            }
            await release.Task.WaitAsync(cancellationToken);
            return TransferCreateResult.Created("1111", ExpiresAt);
        };
        var requests = Enumerable.Range(0, 2)
            .Select(_ => client.SendAsync(CreateTextRequest([1])))
            .ToArray();

        await started.Task.WaitAsync(TimeSpan.FromSeconds(5));
        using var rejected = await client.SendAsync(CreateTextRequest([1]));
        release.TrySetResult();
        var accepted = await Task.WhenAll(requests);
        foreach (var response in accepted)
        {
            using (response)
            {
                Assert.Equal(HttpStatusCode.Created, response.StatusCode);
            }
        }
        Assert.Equal(HttpStatusCode.TooManyRequests, rejected.StatusCode);
    }

    [Fact]
    public async Task Redeem_WhenFourRequestsAreActive_RejectsFifthWithoutQueueing()
    {
        using var factory = new ExchangeWebApplicationFactory();
        using var client = factory.CreateClient();
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var started = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        factory.Store.RedeemHandler = async (_, cancellationToken) =>
        {
            if (factory.Store.IncrementStarted() == 4)
            {
                started.TrySetResult();
            }
            await release.Task.WaitAsync(cancellationToken);
            return null;
        };
        var requests = Enumerable.Range(0, 4)
            .Select(_ => client.PostAsJsonAsync("/api/transfers/redeem", new { code = "1234" }))
            .ToArray();

        await started.Task.WaitAsync(TimeSpan.FromSeconds(5));
        using var rejected = await client.PostAsJsonAsync("/api/transfers/redeem", new { code = "1234" });
        release.TrySetResult();
        var accepted = await Task.WhenAll(requests);
        foreach (var response in accepted)
        {
            using (response)
            {
                Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
            }
        }
        Assert.Equal(HttpStatusCode.TooManyRequests, rejected.StatusCode);
    }

    private static HttpRequestMessage CreateTextRequest(byte[] payload) => new(HttpMethod.Post, "/api/transfers")
    {
        Content = CreateTextForm(payload),
    };

    private static MultipartFormDataContent CreateTextForm(
        byte[] payload,
        string kind = "text",
        string? mode = null,
        string? ttlMinutes = null)
    {
        var content = new MultipartFormDataContent();
        content.Add(new StringContent(kind), "kind");
        if (mode is not null)
        {
            content.Add(new StringContent(mode), "mode");
        }
        if (ttlMinutes is not null)
        {
            content.Add(new StringContent(ttlMinutes), "ttlMinutes");
        }
        content.Add(new ByteArrayContent(payload), "payload");
        return content;
    }

    private static HttpRequestMessage CreateFileRequest(
        byte[] payload,
        string fileName,
        string? mode = null,
        string? ttlMinutes = null)
    {
        var content = new MultipartFormDataContent();
        content.Add(new StringContent("file"), "kind");
        if (mode is not null)
        {
            content.Add(new StringContent(mode), "mode");
        }
        if (ttlMinutes is not null)
        {
            content.Add(new StringContent(ttlMinutes), "ttlMinutes");
        }
        content.Add(new ByteArrayContent(payload), "payload", fileName);
        return new HttpRequestMessage(HttpMethod.Post, "/api/transfers") { Content = content };
    }

    private static async Task<HttpResponseMessage> SendAsync(
        HttpClient client,
        HttpRequestMessage request,
        bool omitContentLength)
    {
        if (!omitContentLength || request.Content is null)
        {
            return await client.SendAsync(request);
        }
        var original = request.Content;
        request.Content = new UnknownLengthContent(original);
        return await client.SendAsync(request);
    }
}

internal sealed class ExchangeWebApplicationFactory : WebApplicationFactory<Program>
{
    public FakeTransferStore Store { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<ITransferStore>();
            services.AddSingleton<ITransferStore>(Store);
        });
    }
}

internal sealed class FakeTransferStore : ITransferStore
{
    private int _createCalls;
    private int _redeemCalls;
    private int _healthCalls;
    private int _startedCount;

    public TransferCreateResult CreateResult { get; set; } = TransferCreateResult.Created(
        "0042",
        new DateTimeOffset(2026, 11, 9, 15, 30, 0, TimeSpan.Zero));

    public TransferPayload? Payload { get; set; }

    public bool IsHealthy { get; set; } = true;

    public TransferUpload? LastUpload { get; private set; }

    public string? LastRedeemedCode { get; private set; }

    public Func<TransferUpload, CancellationToken, Task<TransferCreateResult>>? CreateHandler { get; set; }

    public Func<string, CancellationToken, Task<TransferPayload?>>? RedeemHandler { get; set; }

    public int CreateCalls => Volatile.Read(ref _createCalls);

    public int RedeemCalls => Volatile.Read(ref _redeemCalls);

    public int HealthCalls => Volatile.Read(ref _healthCalls);

    public int IncrementStarted() => Interlocked.Increment(ref _startedCount);

    public async Task<TransferCreateResult> CreateAsync(TransferUpload upload, CancellationToken cancellationToken)
    {
        Interlocked.Increment(ref _createCalls);
        LastUpload = upload;
        return CreateHandler is null
            ? CreateResult
            : await CreateHandler(upload, cancellationToken);
    }

    public async Task<TransferPayload?> RedeemAsync(string code, CancellationToken cancellationToken)
    {
        Interlocked.Increment(ref _redeemCalls);
        LastRedeemedCode = code;
        return RedeemHandler is null
            ? Payload
            : await RedeemHandler(code, cancellationToken);
    }

    public Task<int> CleanupAsync(CancellationToken cancellationToken) => Task.FromResult(0);

    public Task<bool> CheckHealthAsync(CancellationToken cancellationToken)
    {
        Interlocked.Increment(ref _healthCalls);
        return Task.FromResult(IsHealthy);
    }
}

internal sealed class UnknownLengthContent : HttpContent
{
    private readonly HttpContent _innerContent;

    public UnknownLengthContent(HttpContent innerContent)
    {
        _innerContent = innerContent;
        foreach (var header in innerContent.Headers)
        {
            Headers.TryAddWithoutValidation(header.Key, header.Value);
        }
        Headers.ContentLength = null;
    }

    protected override async Task SerializeToStreamAsync(Stream stream, System.Net.TransportContext? context)
    {
        await _innerContent.CopyToAsync(stream);
    }

    protected override async Task SerializeToStreamAsync(
        Stream stream,
        System.Net.TransportContext? context,
        CancellationToken cancellationToken)
    {
        await _innerContent.CopyToAsync(stream, cancellationToken);
    }

    protected override bool TryComputeLength(out long length)
    {
        length = 0;
        return false;
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            _innerContent.Dispose();
        }
        base.Dispose(disposing);
    }
}

internal sealed class BlockingWriteStream : Stream
{
    public TaskCompletionSource WriteStarted { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

    public TaskCompletionSource AllowWrite { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

    public override bool CanRead => false;

    public override bool CanSeek => false;

    public override bool CanWrite => true;

    public override long Length => throw new NotSupportedException();

    public override long Position
    {
        get => throw new NotSupportedException();
        set => throw new NotSupportedException();
    }

    public override void Flush()
    {
    }

    public override int Read(byte[] buffer, int offset, int count) => throw new NotSupportedException();

    public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();

    public override void SetLength(long value) => throw new NotSupportedException();

    public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();

    public override async ValueTask WriteAsync(ReadOnlyMemory<byte> buffer, CancellationToken cancellationToken = default)
    {
        WriteStarted.TrySetResult();
        await AllowWrite.Task.WaitAsync(cancellationToken);
    }
}

internal sealed class BlockingWriteResult : IResult
{
    public async Task ExecuteAsync(HttpContext httpContext)
    {
        await httpContext.Response.Body.WriteAsync(Encoding.UTF8.GetBytes("text"), httpContext.RequestAborted);
    }
}
