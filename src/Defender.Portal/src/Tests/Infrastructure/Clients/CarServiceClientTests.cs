using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Defender.Common.Interfaces;
using Defender.Common.Wrapper.Internal;
using Defender.Portal.Application.Configuration.Options;
using Defender.Portal.Application.DTOs.MyGarage;
using Defender.Portal.Application.Enums;
using Defender.Portal.Application.Models.ApiRequests.MyGarage;
using Defender.Portal.Infrastructure.Clients.CarService;
using Microsoft.Extensions.Options;

namespace Defender.Portal.Tests.Infrastructure.Clients;

public sealed class CarServiceClientTests
{
    [Fact]
    public async Task GetVehiclesAsync_WhenCalled_SendsRouteQueryAndUserAuthorization()
    {
        var handler = new CapturingHandler(Json(EmptyVehiclePage));
        var authentication = CreateAuthenticationMock();
        var sut = CreateClient(handler, authentication.Object);

        await sut.GetVehiclesAsync(true, page: 2, pageSize: 10, cancellationToken: CancellationToken.None);

        Assert.Equal("GET", handler.Request!.Method.Method);
        Assert.Equal("/api/V1/car/vehicles?includeArchived=true&page=2&pageSize=10", handler.Request.RequestUri!.PathAndQuery);
        Assert.Equal("Bearer", handler.Request.Headers.Authorization!.Scheme);
        Assert.Equal("portal-token", handler.Request.Headers.Authorization.Parameter);
        authentication.Verify(item => item.GetAuthenticationHeader(AuthorizationType.User), Times.Once);
    }

    [Fact]
    public async Task GetVehiclesAsync_WhenResponseIsPaged_DeserializesPageMetadata()
    {
        var handler = new CapturingHandler(Json(
            "{\"items\":[{\"id\":\"00000000-0000-0000-0000-000000000001\"}],\"totalItemsCount\":5,\"currentPage\":1,\"pageSize\":2,\"totalPagesCount\":3}"));
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        var result = await sut.GetVehiclesAsync(false, 1, 2, CancellationToken.None);

        Assert.Single(result.Items);
        Assert.Equal(5, result.TotalItemsCount);
        Assert.Equal(1, result.CurrentPage);
        Assert.Equal(2, result.PageSize);
        Assert.Equal(3, result.TotalPagesCount);
    }

    [Fact]
    public async Task CreateVehicleAsync_WhenCalled_SendsTypedJsonToBackendRoute()
    {
        var handler = new CapturingHandler(Json("{\"id\":\"00000000-0000-0000-0000-000000000001\",\"displayName\":\"Roadster\"}"));
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        var result = await sut.CreateVehicleAsync(new CreateVehicleRequest
        {
            DisplayName = "Roadster",
            Make = "Example",
            Model = "X",
            Year = 2026,
            Plate = "ABC-123",
            Vin = null,
        });

        Assert.Equal(HttpMethod.Post, handler.Request!.Method);
        Assert.Equal("/api/V1/car/vehicles", handler.Request.RequestUri!.AbsolutePath);
        Assert.Equal("Roadster", result.DisplayName);
        Assert.Contains("\"displayName\":\"Roadster\"", handler.Body, StringComparison.Ordinal);
        Assert.DoesNotContain("userId", handler.Body, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task GetVehicleAsync_WhenCalled_UsesGuidRouteId()
    {
        var vehicleId = Guid.NewGuid();
        var handler = new CapturingHandler(Json("{\"vehicle\":{\"id\":\"" + vehicleId + "\"},\"maintenanceItems\":[],\"insurancePolicies\":[]}"));
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        await sut.GetVehicleAsync(vehicleId, CancellationToken.None);

        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}", handler.Request!.RequestUri!.AbsolutePath);
    }

    [Fact]
    public async Task UpdateVehicleAsync_WhenCalled_UsesPutAndRouteId()
    {
        var vehicleId = Guid.NewGuid();
        var handler = new CapturingHandler(Json("{\"id\":\"" + vehicleId + "\"}"));
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        await sut.UpdateVehicleAsync(vehicleId, new UpdateVehicleRequest(), CancellationToken.None);

        Assert.Equal(HttpMethod.Put, handler.Request!.Method);
        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}", handler.Request.RequestUri!.AbsolutePath);
    }

    [Theory]
    [InlineData("archive")]
    [InlineData("unarchive")]
    public async Task VehicleStateMutationAsync_WhenCalled_UsesPostSuffix(string suffix)
    {
        var vehicleId = Guid.NewGuid();
        var handler = new CapturingHandler(Json("{\"id\":\"" + vehicleId + "\"}"));
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        if (suffix == "archive")
        {
            await sut.ArchiveVehicleAsync(vehicleId, CancellationToken.None);
        }
        else
        {
            await sut.UnarchiveVehicleAsync(vehicleId, CancellationToken.None);
        }

        Assert.Equal(HttpMethod.Post, handler.Request!.Method);
        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}/{suffix}", handler.Request.RequestUri!.AbsolutePath);
    }

    [Fact]
    public async Task MaintenanceMethods_WhenCalled_UseVehicleAndMaintenanceIds()
    {
        var vehicleId = Guid.NewGuid();
        var maintenanceId = Guid.NewGuid();
        var handler = new CapturingHandler(Json("[]"));
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        await sut.GetMaintenanceItemsAsync(vehicleId, CancellationToken.None);
        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}/maintenance", handler.Request!.RequestUri!.AbsolutePath);

        handler.Response = new HttpResponseMessage(HttpStatusCode.OK) { Content = Json("{\"id\":\"" + maintenanceId + "\"}") };
        await sut.CreateMaintenanceItemAsync(
            vehicleId,
            new CreateMaintenanceItemRequest { Name = "Oil change" },
            CancellationToken.None);
        Assert.Equal(HttpMethod.Post, handler.Request.Method);
        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}/maintenance", handler.Request.RequestUri!.AbsolutePath);
        Assert.Contains("\"name\":\"Oil change\"", handler.Body, StringComparison.Ordinal);

        handler.Response = new HttpResponseMessage(HttpStatusCode.OK) { Content = Json("{\"id\":\"" + maintenanceId + "\"}") };
        await sut.UpdateMaintenanceItemAsync(vehicleId, maintenanceId, new UpdateMaintenanceItemRequest(), CancellationToken.None);
        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}/maintenance/{maintenanceId}", handler.Request.RequestUri!.AbsolutePath);
        Assert.Equal(HttpMethod.Put, handler.Request.Method);

        handler.Response = new HttpResponseMessage(HttpStatusCode.NoContent);
        await sut.DeleteMaintenanceItemAsync(vehicleId, maintenanceId, CancellationToken.None);
        Assert.Equal(HttpMethod.Delete, handler.Request.Method);
        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}/maintenance/{maintenanceId}", handler.Request.RequestUri!.AbsolutePath);
    }

    [Fact]
    public async Task MaintenanceMethods_WhenBaselineFieldsAreProvided_SerializesManualBaselineContract()
    {
        var vehicleId = Guid.NewGuid();
        var maintenanceId = Guid.NewGuid();
        var handler = new CapturingHandler(Json("{\"id\":\"" + maintenanceId + "\"}"));
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);
        var baselineDate = new DateOnly(2025, 1, 2);

        await sut.CreateMaintenanceItemAsync(
            vehicleId,
            new CreateMaintenanceItemRequest
            {
                Name = "Oil change",
                ManualBaselineDate = baselineDate,
                ManualBaselineOdometerKm = 40_000,
            },
            CancellationToken.None);

        Assert.Contains("\"manualBaselineDate\":\"2025-01-02\"", handler.Body, StringComparison.Ordinal);
        Assert.Contains("\"manualBaselineOdometerKm\":40000", handler.Body, StringComparison.Ordinal);

        handler.Response = new HttpResponseMessage(HttpStatusCode.OK) { Content = Json("{\"id\":\"" + maintenanceId + "\"}") };
        await sut.UpdateMaintenanceItemAsync(
            vehicleId,
            maintenanceId,
            new UpdateMaintenanceItemRequest
            {
                ManualBaselineDate = baselineDate,
                ManualBaselineOdometerKm = 40_000,
            },
            CancellationToken.None);

        Assert.Contains("\"manualBaselineDate\":\"2025-01-02\"", handler.Body, StringComparison.Ordinal);
        Assert.Contains("\"manualBaselineOdometerKm\":40000", handler.Body, StringComparison.Ordinal);
        Assert.DoesNotContain("\"lastDate\"", handler.Body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task HistoryMethods_WhenCalled_UsePaginationAndIds()
    {
        var vehicleId = Guid.NewGuid();
        var historyId = Guid.NewGuid();
        var handler = new CapturingHandler(Json("{\"items\":[],\"totalItemsCount\":0,\"currentPage\":2,\"pageSize\":10,\"totalPagesCount\":0}"));
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        await sut.GetHistoryAsync(vehicleId, 2, 10, CancellationToken.None);
        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}/history?page=2&pageSize=10", handler.Request!.RequestUri!.PathAndQuery);

        handler.Response = new HttpResponseMessage(HttpStatusCode.OK) { Content = Json("{\"id\":\"" + historyId + "\"}") };
        await sut.CreateHistoryAsync(
            vehicleId,
            new CreateServiceHistoryRequest { Type = HistoryType.Repair, Title = "Repair" },
            CancellationToken.None);
        Assert.Equal(HttpMethod.Post, handler.Request.Method);
        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}/history", handler.Request.RequestUri!.AbsolutePath);
        Assert.Contains("\"type\":\"Repair\"", handler.Body, StringComparison.Ordinal);

        handler.Response = new HttpResponseMessage(HttpStatusCode.OK) { Content = Json("{\"id\":\"" + historyId + "\"}") };
        await sut.UpdateHistoryAsync(vehicleId, historyId, new UpdateServiceHistoryRequest(), CancellationToken.None);
        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}/history/{historyId}", handler.Request.RequestUri!.AbsolutePath);
        Assert.Equal(HttpMethod.Put, handler.Request.Method);

        handler.Response = new HttpResponseMessage(HttpStatusCode.NoContent);
        await sut.DeleteHistoryAsync(vehicleId, historyId, CancellationToken.None);
        Assert.Equal(HttpMethod.Delete, handler.Request.Method);
        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}/history/{historyId}", handler.Request.RequestUri!.AbsolutePath);
    }

    [Fact]
    public async Task InsuranceMethods_WhenCalled_UseRouteIds()
    {
        var vehicleId = Guid.NewGuid();
        var policyId = Guid.NewGuid();
        var handler = new CapturingHandler(Json("[]"));
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        await sut.GetInsurancePoliciesAsync(vehicleId, CancellationToken.None);
        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}/insurance", handler.Request!.RequestUri!.AbsolutePath);

        handler.Response = new HttpResponseMessage(HttpStatusCode.OK) { Content = Json("{\"id\":\"" + policyId + "\"}") };
        await sut.CreateInsurancePolicyAsync(
            vehicleId,
            new CreateInsurancePolicyRequest { Provider = "Example Insurance" },
            CancellationToken.None);
        Assert.Equal(HttpMethod.Post, handler.Request.Method);
        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}/insurance", handler.Request.RequestUri!.AbsolutePath);
        Assert.Contains("\"provider\":\"Example Insurance\"", handler.Body, StringComparison.Ordinal);

        handler.Response = new HttpResponseMessage(HttpStatusCode.OK) { Content = Json("{\"id\":\"" + policyId + "\"}") };
        await sut.UpdateInsurancePolicyAsync(vehicleId, policyId, new UpdateInsurancePolicyRequest(), CancellationToken.None);
        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}/insurance/{policyId}", handler.Request.RequestUri!.AbsolutePath);
        Assert.Equal(HttpMethod.Put, handler.Request.Method);

        handler.Response = new HttpResponseMessage(HttpStatusCode.NoContent);
        await sut.DeleteInsurancePolicyAsync(vehicleId, policyId, CancellationToken.None);
        Assert.Equal(HttpMethod.Delete, handler.Request.Method);
        Assert.Equal($"/api/V1/car/vehicles/{vehicleId}/insurance/{policyId}", handler.Request.RequestUri!.AbsolutePath);
    }

    [Theory]
    [InlineData(HttpStatusCode.NotFound, "CAR_VEHICLE_NOT_FOUND")]
    [InlineData(HttpStatusCode.Conflict, "CAR_CONCURRENCY_CONFLICT")]
    [InlineData((HttpStatusCode)422, "CAR_HISTORY_COST_PAIR_INVALID")]
    [InlineData(HttpStatusCode.ServiceUnavailable, "CAR_DATABASE_UNAVAILABLE")]
    [InlineData(HttpStatusCode.InternalServerError, "CAR_UNHANDLED_ERROR")]
    public async Task GetVehiclesAsync_WhenUpstreamFails_PreservesStatusCodeAndCarCode(HttpStatusCode status, string code)
    {
        var handler = new CapturingHandler(new HttpResponseMessage(status)
        {
            Content = Json("{\"code\":\"" + code + "\",\"detail\":\"upstream detail\"}"),
        });
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        var exception = await Assert.ThrowsAsync<CarServiceUpstreamException>(() => sut.GetVehiclesAsync(false, cancellationToken: CancellationToken.None));

        Assert.Equal((int)status, exception.Status);
        Assert.Equal(code, exception.Code);
        Assert.Equal("upstream detail", exception.Detail);
    }

    [Fact]
    public async Task GetVehiclesAsync_WhenProblemDetailsUsesExtensions_PreservesCarCode()
    {
        var handler = new CapturingHandler(new HttpResponseMessage(HttpStatusCode.Conflict)
        {
            Content = Json("{\"status\":409,\"detail\":\"conflict\",\"extensions\":{\"code\":\"CAR_CONCURRENCY_CONFLICT\"}}"),
        });
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        var exception = await Assert.ThrowsAsync<CarServiceUpstreamException>(
            () => sut.GetVehiclesAsync(false, cancellationToken: CancellationToken.None));

        Assert.Equal((int)HttpStatusCode.Conflict, exception.Status);
        Assert.Equal("CAR_CONCURRENCY_CONFLICT", exception.Code);
        Assert.Equal("conflict", exception.Detail);
    }

    [Fact]
    public async Task GetVehiclesAsync_WhenErrorBodyRead_ConsumesBodyOnce()
    {
        var content = new CountingContent("{\"code\":\"CAR_UNHANDLED_ERROR\",\"detail\":\"failure\"}");
        var handler = new CapturingHandler(new HttpResponseMessage(HttpStatusCode.InternalServerError) { Content = content });
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        await Assert.ThrowsAsync<CarServiceUpstreamException>(() => sut.GetVehiclesAsync(false, cancellationToken: CancellationToken.None));

        Assert.Equal(1, content.ReadCount);
    }

    [Theory]
    [InlineData("")]
    [InlineData("{")]
    [InlineData("[]")]
    [InlineData("null")]
    [InlineData("\"text\"")]
    [InlineData("123")]
    [InlineData("{\"extensions\":null}")]
    public async Task GetVehiclesAsync_WhenErrorBodyIsNotAProblemObject_UsesStableFallback(string body)
    {
        var handler = new CapturingHandler(new HttpResponseMessage(HttpStatusCode.InternalServerError)
        {
            Content = Json(body),
        });
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        var exception = await Assert.ThrowsAsync<CarServiceUpstreamException>(
            () => sut.GetVehiclesAsync(false, cancellationToken: CancellationToken.None));

        Assert.Equal((int)HttpStatusCode.InternalServerError, exception.Status);
        Assert.Null(exception.Code);
        Assert.Equal(nameof(HttpStatusCode.InternalServerError), exception.Detail);
    }

    [Theory]
    [InlineData("Unknown", 0)]
    [InlineData("Maintenance", 1)]
    [InlineData("Repair", 2)]
    [InlineData("Tire", 3)]
    [InlineData("Other", 4)]
    [InlineData("Accident", 5)]
    public async Task GetHistoryAsync_WhenResponseUsesHistoryTypeName_DeserializesStableNumericValue(string type, int expectedValue)
    {
        var vehicleId = Guid.NewGuid();
        var handler = new CapturingHandler(Json(
            "{\"items\":[{\"type\":\"" + type + "\"}],\"totalItemsCount\":1,\"currentPage\":0,\"pageSize\":25,\"totalPagesCount\":1}"));
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        var result = await sut.GetHistoryAsync(vehicleId, cancellationToken: CancellationToken.None);

        Assert.Equal(expectedValue, (int)result.Items.Single().Type);
    }

    [Fact]
    public async Task CreateHistoryAsync_WhenAccident_SendsAndDeserializesNamedEnumValue()
    {
        var vehicleId = Guid.NewGuid();
        var historyId = Guid.NewGuid();
        var handler = new CapturingHandler(Json("{\"id\":\"" + historyId + "\",\"type\":\"Accident\"}"));
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        var result = await sut.CreateHistoryAsync(
            vehicleId,
            new CreateServiceHistoryRequest { Type = (HistoryType)5, Title = "Accident" },
            CancellationToken.None);

        Assert.Equal(HttpMethod.Post, handler.Request!.Method);
        Assert.Contains("\"type\":\"Accident\"", handler.Body, StringComparison.Ordinal);
        Assert.Equal(5, (int)result.Type);
    }

    [Fact]
    public async Task GetHistoryAsync_WhenResponseUsesNumericEnum_RejectsIntegerValue()
    {
        var vehicleId = Guid.NewGuid();
        var handler = new CapturingHandler(Json(
            "{\"items\":[{\"type\":1}],\"totalItemsCount\":1,\"currentPage\":0,\"pageSize\":25,\"totalPagesCount\":1}"));
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);

        await Assert.ThrowsAsync<JsonException>(
            () => sut.GetHistoryAsync(vehicleId, cancellationToken: CancellationToken.None));
    }

    [Fact]
    public async Task GetVehiclesAsync_WhenHttpHandlerCancels_PropagatesCancellation()
    {
        var handler = new CancellingHandler();
        var sut = CreateClient(handler, CreateAuthenticationMock().Object);
        using var source = new CancellationTokenSource();
        var task = sut.GetVehiclesAsync(false, cancellationToken: source.Token);

        await handler.Entered.Task;
        source.Cancel();

        var exception = await Assert.ThrowsAnyAsync<OperationCanceledException>(
            () => task);

        Assert.IsNotType<CarServiceUpstreamException>(exception);
        Assert.True(handler.RequestCancellationToken.IsCancellationRequested);
    }

    private const string EmptyVehiclePage = "{\"items\":[],\"totalItemsCount\":0,\"currentPage\":0,\"pageSize\":25,\"totalPagesCount\":0}";

    private static Mock<IAuthenticationHeaderAccessor> CreateAuthenticationMock()
    {
        var authentication = new Mock<IAuthenticationHeaderAccessor>();
        authentication
            .Setup(item => item.GetAuthenticationHeader(AuthorizationType.User))
            .ReturnsAsync(new AuthenticationHeaderValue("Bearer", "portal-token"));
        return authentication;
    }

    private static CarServiceClient CreateClient(HttpMessageHandler handler, IAuthenticationHeaderAccessor authentication) =>
        new(new HttpClient(handler), authentication, Options.Create(new CarServiceOptions { Url = "https://car.test///" }));

    private static StringContent Json(string value) => new(value, Encoding.UTF8, "application/json");

    private sealed class CapturingHandler : HttpMessageHandler
    {
        public CapturingHandler(HttpContent content)
        {
            Response = new HttpResponseMessage(HttpStatusCode.OK) { Content = content };
        }

        public CapturingHandler(HttpResponseMessage response)
        {
            Response = response;
        }

        public HttpResponseMessage Response { get; set; }

        public HttpRequestMessage? Request { get; private set; }

        public string Body { get; private set; } = string.Empty;

        public CancellationToken RequestCancellationToken { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Request = request;
            RequestCancellationToken = cancellationToken;
            Body = request.Content is null ? string.Empty : await request.Content.ReadAsStringAsync(cancellationToken);
            return Response;
        }
    }

    private sealed class CancellingHandler : HttpMessageHandler
    {
        public TaskCompletionSource<bool> Entered { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public CancellationToken RequestCancellationToken { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            RequestCancellationToken = cancellationToken;
            Entered.SetResult(true);
            await Task.Delay(Timeout.InfiniteTimeSpan, cancellationToken);
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = Json("[]") };
        }
    }

    private sealed class CountingContent(string value) : HttpContent
    {
        private readonly byte[] bytes = Encoding.UTF8.GetBytes(value);

        public int ReadCount { get; private set; }

        protected override Task<Stream> CreateContentReadStreamAsync() => Task.FromResult<Stream>(new MemoryStream(bytes));

        protected override Task SerializeToStreamAsync(Stream stream, TransportContext? context)
        {
            ReadCount++;
            return stream.WriteAsync(bytes).AsTask();
        }

        protected override bool TryComputeLength(out long length)
        {
            length = bytes.Length;
            return true;
        }

    }
}
