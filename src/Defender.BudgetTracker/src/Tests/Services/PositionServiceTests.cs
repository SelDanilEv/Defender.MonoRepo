using Defender.BudgetTracker.Application.Common.Interfaces.Repositories;
using Defender.BudgetTracker.Application.Models.Positions;
using Defender.BudgetTracker.Application.Services;
using Defender.BudgetTracker.Domain.Entities.Position;
using Defender.BudgetTracker.Domain.Enums;
using Defender.Common.DB.Model;
using Defender.Common.DB.Pagination;
using Defender.Common.Errors;
using Defender.Common.Exceptions;
using Moq;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MongoDB.Driver;

namespace Defender.BudgetTracker.Tests.Services;

public class PositionServiceTests
{
    private readonly Mock<IPositionRepository> _positionRepository = new();
    private readonly Mock<Defender.Common.Interfaces.ICurrentAccountAccessor> _currentAccountAccessor = new();

    private PositionService CreateSut()
        => new(_positionRepository.Object, _currentAccountAccessor.Object);

    [Fact]
    public async Task GetCurrentUserPositionsAsync_WhenCalled_UsesCurrentUserId()
    {
        var userId = Guid.NewGuid();
        var paginationRequest = new PaginationRequest();
        var expected = new PagedResult<Position> { Items = [new Position()] };
        _currentAccountAccessor.Setup(x => x.GetAccountId()).Returns(userId);
        _positionRepository
            .Setup(x => x.GetPositionsAsync(paginationRequest, userId))
            .ReturnsAsync(expected);

        var result = await CreateSut().GetCurrentUserPositionsAsync(paginationRequest);

        Assert.Same(expected, result);
        _positionRepository.Verify(x => x.GetPositionsAsync(paginationRequest, userId), Times.Once);
    }

    [Fact]
    public async Task CreatePositionAsync_WhenCalled_AssignsCurrentUserId()
    {
        var userId = Guid.NewGuid();
        var request = new CreatePositionRequest
        {
            Name = "Salary",
            Currency = Currency.PLN,
            Tags = ["income"],
            OrderPriority = 1
        };
        _currentAccountAccessor.Setup(x => x.GetAccountId()).Returns(userId);
        _positionRepository
            .Setup(x => x.CreatePositionAsync(It.IsAny<Position>()))
            .ReturnsAsync((Position p) => p);

        var result = await CreateSut().CreatePositionAsync(request);

        Assert.Equal(userId, result.UserId);
        Assert.Equal(request.Name, result.Name);
        Assert.Equal(request.Currency, result.Currency);
        _positionRepository.Verify(x => x.CreatePositionAsync(It.IsAny<Position>()), Times.Once);
    }

    [Fact]
    public async Task UpdatePositionAsync_WhenCalled_DelegatesToRepository()
    {
        var positionId = Guid.NewGuid();
        var request = new UpdatePositionRequest
        {
            Id = positionId,
            Name = "Updated",
            Currency = Currency.USD
        };
        var updated = new Position { Id = positionId, Name = "Updated" };
        _positionRepository
            .Setup(x => x.GetPositionAsync(positionId))
            .ReturnsAsync(new Position { Id = positionId, Currency = Currency.PLN, Tags = ["PLN"] });
        _positionRepository
            .Setup(x => x.UpdatePositionAsync(It.IsAny<Defender.Common.DB.Model.UpdateModelRequest<Position>>()))
            .ReturnsAsync(updated);

        var result = await CreateSut().UpdatePositionAsync(request);

        Assert.Equal("Updated", result.Name);
        _positionRepository.Verify(x => x.UpdatePositionAsync(It.IsAny<Defender.Common.DB.Model.UpdateModelRequest<Position>>()), Times.Once);
    }

    [Fact]
    public async Task DeletePositionAsync_WhenCalled_DeletesAndReturnsId()
    {
        var positionId = Guid.NewGuid();
        _positionRepository.Setup(x => x.DeletePositionAsync(positionId)).Returns(Task.CompletedTask);

        var result = await CreateSut().DeletePositionAsync(positionId);

        Assert.Equal(positionId, result);
        _positionRepository.Verify(x => x.DeletePositionAsync(positionId), Times.Once);
    }

    [Fact]
    public async Task CreatePositionAsync_WhenTagsUnsortedAndCurrencyTagMissing_StoresNormalizedTags()
    {
        var request = new CreatePositionRequest
        {
            Name = "Salary",
            Currency = Currency.PLN,
            Tags = ["b", "A"]
        };
        Position? created = null;
        _positionRepository
            .Setup(x => x.CreatePositionAsync(It.IsAny<Position>()))
            .Callback((Position p) => created = p)
            .ReturnsAsync((Position p) => p);

        await CreateSut().CreatePositionAsync(request);

        Assert.NotNull(created);
        Assert.Equal(["A", "b", "PLN"], created.Tags);
    }

    [Fact]
    public async Task UpdatePositionAsync_WhenCurrencyChangesAndTagsOmitted_SwapsCurrencyTagInStoredTags()
    {
        var positionId = Guid.NewGuid();
        var captured = SetupUpdate(positionId, Currency.PLN, ["PLN", "x"]);

        await CreateSut().UpdatePositionAsync(new UpdatePositionRequest
        {
            Id = positionId,
            Currency = Currency.USD
        });

        Assert.Equal(["USD", "x"], ReadTagsFromUpdate(captured()));
    }

    [Fact]
    public async Task UpdatePositionAsync_WhenTagsSupplied_StoresNormalizedTags()
    {
        var positionId = Guid.NewGuid();
        var captured = SetupUpdate(positionId, Currency.PLN, ["PLN", "old"]);

        await CreateSut().UpdatePositionAsync(new UpdatePositionRequest
        {
            Id = positionId,
            Tags = ["  zeta", "Alpha", "alpha"]
        });

        Assert.Equal(["Alpha", "PLN", "zeta"], ReadTagsFromUpdate(captured()));
    }

    [Fact]
    public async Task UpdatePositionAsync_WhenOnlyNameChanges_KeepsCurrencyTag()
    {
        var positionId = Guid.NewGuid();
        var captured = SetupUpdate(positionId, Currency.PLN, ["PLN", "x"]);

        await CreateSut().UpdatePositionAsync(new UpdatePositionRequest
        {
            Id = positionId,
            Name = "Renamed"
        });

        Assert.Equal(["PLN", "x"], ReadTagsFromUpdate(captured()));
    }

    [Fact]
    public async Task UpdatePositionAsync_WhenPositionMissing_ThrowsServiceException()
    {
        var positionId = Guid.NewGuid();
        _positionRepository
            .Setup(x => x.GetPositionAsync(positionId))
            .ReturnsAsync((Position?)null);

        var exception = await Assert.ThrowsAsync<ServiceException>(
            () => CreateSut().UpdatePositionAsync(new UpdatePositionRequest { Id = positionId }));

        Assert.True(exception.IsErrorCode(ErrorCode.CM_NotFound));
        _positionRepository.Verify(
            x => x.UpdatePositionAsync(It.IsAny<UpdateModelRequest<Position>>()), Times.Never);
    }

    private Func<UpdateModelRequest<Position>> SetupUpdate(
        Guid positionId, Currency existingCurrency, List<string> existingTags)
    {
        UpdateModelRequest<Position>? captured = null;
        _positionRepository
            .Setup(x => x.GetPositionAsync(positionId))
            .ReturnsAsync(new Position { Id = positionId, Currency = existingCurrency, Tags = existingTags });
        _positionRepository
            .Setup(x => x.UpdatePositionAsync(It.IsAny<UpdateModelRequest<Position>>()))
            .Callback((UpdateModelRequest<Position> r) => captured = r)
            .ReturnsAsync(new Position { Id = positionId });

        return () => captured ?? throw new InvalidOperationException("Update was not captured.");
    }

    private static string[] ReadTagsFromUpdate(UpdateModelRequest<Position> request)
    {
        var renderArgs = new RenderArgs<Position>(
            BsonSerializer.LookupSerializer<Position>(),
            BsonSerializer.SerializerRegistry,
            new PathRenderArgs(null, false),
            false,
            false,
            false,
            default);
        var set = request.BuildUpdateDefinition().Render(renderArgs).AsBsonDocument["$set"].AsBsonDocument;
        var tags = set.Single(e => string.Equals(e.Name, nameof(Position.Tags), StringComparison.OrdinalIgnoreCase));

        return tags.Value.AsBsonArray.Select(v => v.AsString).ToArray();
    }
}
