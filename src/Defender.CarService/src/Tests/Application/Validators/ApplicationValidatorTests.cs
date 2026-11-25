using Defender.CarService.Application.Requests.History;
using Defender.CarService.Application.Requests.Insurance;
using Defender.CarService.Application.Requests.Maintenance;
using Defender.CarService.Application.Requests.Vehicles;
using Defender.CarService.Domain.Enums;

namespace Defender.CarService.Tests.Application.Validators;

public sealed class ApplicationValidatorTests
{
    [Fact]
    public async Task CreateVehicle_WhenDisplayNameBlank_ReturnsStableCode()
    {
        var request = new CreateVehicleCommand
        {
            DisplayName = " ",
            Make = "BMW",
            Model = "E46",
            Year = 2002,
            Plate = "ABC-123",
        };

        var result = await new CreateVehicleCommandValidator().ValidateAsync(request);

        Assert.Contains(result.Errors, error => error.ErrorMessage == "CAR_VEHICLE_DISPLAY_NAME_REQUIRED");
    }

    [Fact]
    public async Task CreateMaintenance_WhenBothIntervalsMissing_ReturnsStableCode()
    {
        var request = new CreateMaintenanceItemCommand
        {
            VehicleId = Guid.NewGuid(),
            Name = "Oil",
        };

        var result = await new CreateMaintenanceItemCommandValidator().ValidateAsync(request);

        Assert.Contains(result.Errors, error => error.ErrorMessage == "CAR_MAINTENANCE_INTERVAL_REQUIRED");
    }

    [Fact]
    public async Task CreateHistory_WhenCostPairIncomplete_ReturnsStableCode()
    {
        var request = new CreateHistoryCommand
        {
            VehicleId = Guid.NewGuid(),
            Date = new DateOnly(2026, 1, 1),
            OdometerKm = 10,
            Type = HistoryType.Repair,
            Title = "Repair",
            CostAmountMinor = 100,
        };

        var result = await new CreateHistoryCommandValidator().ValidateAsync(request);

        var failure = Assert.Single(result.Errors, error => error.ErrorMessage == "CAR_HISTORY_COST_PAIR_INVALID");
        Assert.Equal(nameof(CreateHistoryCommand.CostAmountMinor), failure.PropertyName);
    }

    [Fact]
    public async Task CreateHistory_WhenAccidentType_IsValid()
    {
        var result = await new CreateHistoryCommandValidator().ValidateAsync(CreateHistory((HistoryType)5));

        Assert.True(result.IsValid);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    public async Task CreateHistory_WhenTypeIsUnknownOrUndefined_ReturnsStableCode(int type)
    {
        var result = await new CreateHistoryCommandValidator().ValidateAsync(CreateHistory((HistoryType)type));

        Assert.Contains(result.Errors, error => error.ErrorMessage == "CAR_HISTORY_TYPE_INVALID");
    }

    [Fact]
    public async Task UpdateHistory_WhenAccidentType_IsValid()
    {
        var result = await new UpdateHistoryCommandValidator().ValidateAsync(UpdateHistory((HistoryType)5));

        Assert.True(result.IsValid);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    public async Task UpdateHistory_WhenTypeIsUnknownOrUndefined_ReturnsStableCode(int type)
    {
        var result = await new UpdateHistoryCommandValidator().ValidateAsync(UpdateHistory((HistoryType)type));

        Assert.Contains(result.Errors, error => error.ErrorMessage == "CAR_HISTORY_TYPE_INVALID");
    }

    [Fact]
    public async Task GetHistory_WhenPageSizeExceedsMaximum_ReturnsStableCode()
    {
        var request = new GetHistoryQuery
        {
            VehicleId = Guid.NewGuid(),
            Page = 0,
            PageSize = 101,
        };

        var result = await new GetHistoryQueryValidator().ValidateAsync(request);

        Assert.Contains(result.Errors, error => error.ErrorMessage == "CAR_HISTORY_PAGINATION_INVALID");
    }

    [Fact]
    public async Task CreateInsurance_WhenStartAfterEnd_ReturnsStableCode()
    {
        var request = new CreateInsurancePolicyCommand
        {
            VehicleId = Guid.NewGuid(),
            Provider = "Provider",
            StartDate = new DateOnly(2026, 2, 1),
            EndDate = new DateOnly(2026, 1, 1),
        };

        var result = await new CreateInsurancePolicyCommandValidator().ValidateAsync(request);

        Assert.Contains(result.Errors, error => error.ErrorMessage == "CAR_INSURANCE_DATE_RANGE_INVALID");
    }

    [Fact]
    public async Task GetVehicles_WhenPageIsNegative_ReturnsStableCode()
    {
        var request = new GetVehiclesQuery { Page = -1, PageSize = 25 };

        var result = await new GetVehiclesQueryValidator().ValidateAsync(request);

        Assert.Contains(result.Errors, error => error.ErrorMessage == "CAR_VEHICLES_PAGINATION_INVALID");
    }

    [Theory]
    [InlineData(0)]
    [InlineData(101)]
    public async Task GetVehicles_WhenPageSizeOutsideAllowedRange_ReturnsStableCode(int pageSize)
    {
        var request = new GetVehiclesQuery { Page = 0, PageSize = pageSize };

        var result = await new GetVehiclesQueryValidator().ValidateAsync(request);

        Assert.Contains(result.Errors, error => error.ErrorMessage == "CAR_VEHICLES_PAGINATION_INVALID");
    }

    [Theory]
    [InlineData(1)]
    [InlineData(100)]
    public async Task GetVehicles_WhenPageSizeAtBoundary_IsValid(int pageSize)
    {
        var request = new GetVehiclesQuery { Page = 0, PageSize = pageSize };

        var result = await new GetVehiclesQueryValidator().ValidateAsync(request);

        Assert.True(result.IsValid);
    }

    [Fact]
    public async Task CreateHistory_WhenLinkedMaintenanceIdsAreNull_ReturnsStableCode()
    {
        var result = await new CreateHistoryCommandValidator().ValidateAsync(new CreateHistoryCommand
        {
            VehicleId = Guid.NewGuid(),
            Date = new DateOnly(2026, 1, 1),
            OdometerKm = 1,
            Type = HistoryType.Maintenance,
            Title = "Service",
            LinkedMaintenanceItemIds = null!,
        });

        Assert.Contains(result.Errors, error => error.ErrorMessage == "CAR_HISTORY_LINK_INVALID");
    }

    private static CreateHistoryCommand CreateHistory(HistoryType type) => new()
    {
        VehicleId = Guid.NewGuid(),
        Date = DateOnly.FromDateTime(DateTime.UtcNow),
        OdometerKm = 10,
        Type = type,
        Title = "Accident",
    };

    private static UpdateHistoryCommand UpdateHistory(HistoryType type) => new()
    {
        VehicleId = Guid.NewGuid(),
        HistoryId = Guid.NewGuid(),
        Date = DateOnly.FromDateTime(DateTime.UtcNow),
        OdometerKm = 10,
        Type = type,
        Title = "Accident",
    };
}
