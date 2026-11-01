using Defender.Common.Configuration.Options;
using Defender.Common.Errors;
using Defender.Common.Exceptions;
using Defender.TravelCalendarService.Application.Common.Interfaces.Repositories;
using Defender.TravelCalendarService.Domain.Entities;
using Microsoft.Extensions.Options;
using MongoDB.Driver;

namespace Defender.TravelCalendarService.Infrastructure.Repositories;

public class TravelItineraryRepository : ITravelItineraryRepository
{
    private readonly IMongoCollection<TravelItinerary> _mongoCollection;
    private readonly Lazy<Task> indexes;

    public TravelItineraryRepository(IOptions<MongoDbOptions> options)
    {
        var client = new MongoClient(options.Value.ConnectionString);
        _mongoCollection = client.GetDatabase(options.Value.GetDatabaseName()).GetCollection<TravelItinerary>("TravelItineraries");
        indexes = new Lazy<Task>(CreateIndexesAsync);
    }

    public async Task<TravelItinerary?> GetByEventIdAsync(Guid eventId, CancellationToken cancellationToken)
    {
        try
        {
            await indexes.Value;
            return await _mongoCollection.Find(item => item.EventId == eventId).FirstOrDefaultAsync(cancellationToken);
        }
        catch (Exception exception)
        {
            throw new ServiceException(ErrorCode.CM_DatabaseIssue, exception);
        }
    }

    public async Task<bool> AddAsync(TravelItinerary itinerary, CancellationToken cancellationToken)
    {
        try
        {
            await indexes.Value;
            await _mongoCollection.InsertOneAsync(itinerary, cancellationToken: cancellationToken);
            return true;
        }
        catch (MongoWriteException exception) when (exception.WriteError.Category == ServerErrorCategory.DuplicateKey)
        {
            return false;
        }
        catch (Exception exception)
        {
            throw new ServiceException(ErrorCode.CM_DatabaseIssue, exception);
        }
    }

    public async Task<bool> ReplaceAsync(TravelItinerary itinerary, long expectedVersion, CancellationToken cancellationToken)
    {
        try
        {
            var filter = Builders<TravelItinerary>.Filter.Eq(item => item.Id, itinerary.Id)
                & Builders<TravelItinerary>.Filter.Eq(item => item.Version, expectedVersion);
            var result = await _mongoCollection.ReplaceOneAsync(filter, itinerary, new ReplaceOptions { IsUpsert = false }, cancellationToken);
            return result.ModifiedCount == 1;
        }
        catch (Exception exception)
        {
            throw new ServiceException(ErrorCode.CM_DatabaseIssue, exception);
        }
    }

    private Task CreateIndexesAsync()
        => _mongoCollection.Indexes.CreateManyAsync(
        [
            new CreateIndexModel<TravelItinerary>(Builders<TravelItinerary>.IndexKeys.Ascending(item => item.EventId), new CreateIndexOptions { Name = "ux_event_id", Unique = true }),
            new CreateIndexModel<TravelItinerary>(Builders<TravelItinerary>.IndexKeys.Ascending(item => item.OwnerUserId), new CreateIndexOptions { Name = "ix_owner_user_id" }),
        ]);
}
