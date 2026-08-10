using System.Linq.Expressions;
using System.Reflection;
using Dapper;
using Defender.DistributedCache.Configuration.Options;
using Defender.DistributedCache.Postgres;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Moq;

namespace Defender.DistributedCache.Tests;

public class PostgresDistributedCacheUnitTests
{
    private static readonly DistributedCacheOptions Options = new()
    {
        ConnectionString = "Host=127.0.0.1;Port=1;Database=cache_database;Username=postgres;Password=postgres;Timeout=1;Command Timeout=1;Pooling=false",
        CacheTableName = "cache",
        TtlForCacheEntriesSeconds = 30
    };

    [Fact]
    public async Task Add_WhenConnectionIsNotEstablished_DoesNotThrow()
    {
        var sut = CreateSut();

        var exception = await Record.ExceptionAsync(() =>
            sut.Add(model => model.Name, new TestModel { Name = "alpha", Age = 20 }));

        Assert.Null(exception);
    }

    [Fact]
    public async Task GetByKey_WhenConnectionIsNotEstablishedAndFetchIsMissing_ReturnsNull()
    {
        var sut = CreateSut();

        var result = await sut.Get<TestModel>("missing");

        Assert.Null(result);
    }

    [Fact]
    public async Task GetByKey_WhenConnectionIsNotEstablishedAndFetchIsProvided_ReturnsFetchedValue()
    {
        var sut = CreateSut();
        var expected = new TestModel { Name = "beta", Age = 22 };

        var result = await sut.Get("key", () => Task.FromResult(expected));

        Assert.NotNull(result);
        Assert.Equal(expected.Name, result.Name);
        Assert.Equal(expected.Age, result.Age);
    }

    [Fact]
    public async Task GetByExpressions_WhenConnectionIsNotEstablishedAndFetchIsProvided_ReturnsFetchedValue()
    {
        var sut = CreateSut();
        var expected = new TestModel { Name = "gamma", Age = 33 };
        var expressions = new List<Expression<Func<TestModel, bool>>> { x => x.Name == expected.Name };

        var result = await sut.Get(expressions, x => x.Name, () => Task.FromResult(expected));

        Assert.NotNull(result);
        Assert.Equal(expected.Name, result.Name);
        Assert.Equal(expected.Age, result.Age);
    }

    [Fact]
    public async Task Invalidate_WhenConnectionIsNotEstablished_DoesNotThrow()
    {
        var sut = CreateSut();

        var exception = await Record.ExceptionAsync(() => sut.Invalidate("key"));

        Assert.Null(exception);
    }

    [Fact]
    public async Task ExecuteNonQueryAsync_WhenDatabaseCommandFails_LogsWarningAndDoesNotThrow()
    {
        var logger = new Mock<ILogger<PostgresDistributedCache>>();
        var sut = new PostgresDistributedCache(
            Microsoft.Extensions.Options.Options.Create(Options),
            logger.Object,
            (_, _) => Task.FromResult<string?>(null));
        var method = typeof(PostgresDistributedCache)
            .GetMethod("ExecuteNonQueryAsync", BindingFlags.Instance | BindingFlags.NonPublic)!;

        var task = (Task)method.Invoke(sut, new object[] { "DELETE FROM cache", new { Key = "key" } })!;
        var exception = await Record.ExceptionAsync(() => task);

        Assert.Null(exception);
        logger.Verify(x => x.Log(
            LogLevel.Warning,
            It.IsAny<EventId>(),
            It.Is<It.IsAnyType>((state, _) => state.ToString()!.Contains("cache maintenance", StringComparison.OrdinalIgnoreCase)),
            It.IsAny<Exception>(),
            It.IsAny<Func<It.IsAnyType, Exception?, string>>()), Times.Once);
    }

    [Fact]
    public async Task InvalidateByExpressions_WhenConnectionIsNotEstablished_DoesNotThrow()
    {
        var sut = CreateSut();
        var expressions = new List<Expression<Func<TestModel, bool>>> { x => x.Age == 20 };

        var exception = await Record.ExceptionAsync(() => sut.Invalidate(expressions));

        Assert.Null(exception);
    }

    [Fact]
    public async Task Add_WhenConnectionFlagIsForcedTrue_ExecutesConnectedPathWithoutThrowing()
    {
        var sut = CreateSut();
        SetConnectionEstablished(sut, true);

        var exception = await Record.ExceptionAsync(() =>
            sut.Add(model => model.Name, new TestModel { Name = "epsilon", Age = 30 }, null));

        Assert.Null(exception);
    }

    [Fact]
    public async Task GetByKey_WhenConnectionFlagIsForcedTrueAndNoFallback_ReturnsNull()
    {
        var sut = CreateSut();
        SetConnectionEstablished(sut, true);

        var result = await sut.Get<TestModel>("missing-key", null);

        Assert.Null(result);
    }

    [Fact]
    public async Task GetByKey_WhenConnectionFlagIsForcedTrueAndFallbackProvided_ReturnsFetchedValue()
    {
        var sut = CreateSut();
        SetConnectionEstablished(sut, true);
        var expected = new TestModel { Name = "zeta", Age = 31 };

        var result = await sut.Get("missing-key", () => Task.FromResult(expected), TimeSpan.FromSeconds(3));

        Assert.NotNull(result);
        Assert.Equal(expected.Name, result.Name);
        Assert.Equal(expected.Age, result.Age);
    }

    [Fact]
    public async Task GetByExpressions_WhenConnectionFlagIsForcedTrueAndFallbackMissing_ReturnsNull()
    {
        var sut = CreateSut();
        SetConnectionEstablished(sut, true);
        var expressions = new List<Expression<Func<TestModel, bool>>> { x => x.Age == 10 };

        var result = await sut.Get<TestModel>(expressions);

        Assert.Null(result);
    }

    [Fact]
    public async Task GetByExpressions_WhenConnectionFlagIsForcedTrueAndFallbackProvided_ReturnsFetchedValue()
    {
        var sut = CreateSut();
        SetConnectionEstablished(sut, true);
        var expected = new TestModel { Name = "eta", Age = 44 };
        var expressions = new List<Expression<Func<TestModel, bool>>> { x => x.Name == expected.Name };

        var result = await sut.Get(expressions, model => model.Name, () => Task.FromResult(expected), TimeSpan.FromSeconds(2));

        Assert.NotNull(result);
        Assert.Equal(expected.Name, result.Name);
        Assert.Equal(expected.Age, result.Age);
    }

    [Fact]
    public async Task InvalidateByExpressions_WhenConnectionFlagIsForcedTrue_DoesNotThrow()
    {
        var sut = CreateSut();
        SetConnectionEstablished(sut, true);
        var expressions = new List<Expression<Func<TestModel, bool>>> { x => x.Name == "invalidate" };

        var exception = await Record.ExceptionAsync(() => sut.Invalidate(expressions));

        Assert.Null(exception);
    }

    [Fact]
    public async Task GetByKey_WhenQueryExecuted_AddsExpirationFilterWithoutExtraQuery()
    {
        var executedQueryCount = 0;
        var capturedQuery = string.Empty;
        var sut = new PostgresDistributedCache(
            Microsoft.Extensions.Options.Options.Create(Options),
            new Mock<ILogger<PostgresDistributedCache>>().Object,
            (query, _) =>
            {
                executedQueryCount++;
                capturedQuery = query;
                return Task.FromResult<string?>(null);
            });

        var result = await sut.Get<TestModel>("missing-key");

        Assert.Null(result);
        Assert.Contains("expiration > NOW()", capturedQuery, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(1, executedQueryCount);
    }

    [Fact]
    public async Task GetByExpressions_WhenQueryExecuted_OrdersByLatestExpirationAndLimitsToOne()
    {
        var capturedQuery = string.Empty;
        var sut = new PostgresDistributedCache(
            Microsoft.Extensions.Options.Options.Create(Options),
            new Mock<ILogger<PostgresDistributedCache>>().Object,
            (query, _) =>
            {
                capturedQuery = query;
                return Task.FromResult<string?>(null);
            });

        await sut.Get<TestModel>([model => model.Name == "same"]);

        Assert.Contains("ORDER BY expiration DESC", capturedQuery, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("LIMIT 1", capturedQuery, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void BuildCreateTableQuery_WhenCalled_UsesTimeZoneAwareExpiration()
    {
        var query = InvokeSchemaQuery("BuildCreateTableQuery");

        Assert.Contains("expiration TIMESTAMPTZ NOT NULL", query, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void BuildExpirationMigrationQuery_WhenCalled_PreservesUtcInstant()
    {
        var query = InvokeSchemaQuery("BuildExpirationMigrationQuery");

        Assert.Contains("ALTER COLUMN expiration TYPE TIMESTAMPTZ", query, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("AT TIME ZONE 'UTC'", query, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void BuildCreateIndexesQuery_WhenCalled_CreatesExpirationAndJsonbIndexes()
    {
        var query = InvokeSchemaQuery("BuildCreateIndexesQuery");

        Assert.Contains("cache_expiration_idx", query, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("ON cache (expiration)", query, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("cache_value_gin_idx", query, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("USING GIN (value jsonb_path_ops)", query, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void CheckIfConnectionEstablished_WhenFlagIsTrue_ReturnsTrue()
    {
        var sut = CreateSut();
        var flagProperty = typeof(PostgresDistributedCache)
            .GetProperty("IsConnectionEstablished", BindingFlags.Instance | BindingFlags.NonPublic)!;
        flagProperty.SetValue(sut, true);

        var method = typeof(PostgresDistributedCache)
            .GetMethod("CheckIfConnectionEstablished", BindingFlags.Instance | BindingFlags.NonPublic)!;

        var result = (bool)method.Invoke(sut, Array.Empty<object>())!;

        Assert.True(result);
    }

    [Fact]
    public void ParseExpressions_WhenBinaryExpressionsProvided_ReturnsSqlConditionsAndParameters()
    {
        var expressions = new List<Expression<Func<TestModel, bool>>>
        {
            x => x.Name == "john",
            x => x.Age == 40
        };

        var parseMethod = typeof(PostgresDistributedCache)
            .GetMethod("ParseExpressions", BindingFlags.NonPublic | BindingFlags.Static)!
            .MakeGenericMethod(typeof(TestModel));

        var (conditions, parameters) =
            ((List<string>, DynamicParameters))parseMethod.Invoke(null, new object[] { expressions })!;

        Assert.Equal(2, conditions.Count);
        Assert.All(conditions, condition => Assert.Contains("jsonb_build_object", condition));
        Assert.Contains("Name", parameters.ParameterNames);
        Assert.Contains("Age", parameters.ParameterNames);
    }

    [Fact]
    public void ParseExpressions_WhenUnsupportedExpressionProvided_ThrowsNotSupportedException()
    {
        var expressions = new List<Expression<Func<TestModel, bool>>>
        {
            x => x.Name.StartsWith("j")
        };

        var parseMethod = typeof(PostgresDistributedCache)
            .GetMethod("ParseExpressions", BindingFlags.NonPublic | BindingFlags.Static)!
            .MakeGenericMethod(typeof(TestModel));

        var exception = Assert.Throws<TargetInvocationException>(() =>
            parseMethod.Invoke(null, new object[] { expressions }));

        Assert.IsType<NotSupportedException>(exception.InnerException);
    }

    [Fact]
    public void GetMemberExpression_WhenUnaryExpressionProvided_ReturnsInnerMember()
    {
        Expression<Func<TestModel, object>> expression = x => x.Age;

        var method = typeof(PostgresDistributedCache)
            .GetMethod("GetMemberExpression", BindingFlags.NonPublic | BindingFlags.Static)!;

        var memberExpression = (MemberExpression?)method.Invoke(null, new object[] { expression.Body });

        Assert.NotNull(memberExpression);
        Assert.Equal("Age", memberExpression.Member.Name);
    }

    [Fact]
    public void GetExpressionValue_WhenConstantMemberAndMethodCallProvided_ReturnsValues()
    {
        const int expectedAge = 27;
        var data = new TestModel { Name = "delta", Age = expectedAge };
        Expression<Func<TestModel>> memberLambda = () => data;
        Expression<Func<string>> methodCallLambda = () => data.Name.ToUpperInvariant();

        var method = typeof(PostgresDistributedCache)
            .GetMethod("GetExpressionValue", BindingFlags.NonPublic | BindingFlags.Static)!;

        var constantValue = method.Invoke(null, new object[] { Expression.Constant(42) });
        var memberValue = (TestModel?)method.Invoke(null, new object[] { memberLambda.Body });
        var methodCallValue = (string?)method.Invoke(null, new object[] { methodCallLambda.Body });

        Assert.Equal(42, constantValue);
        Assert.NotNull(memberValue);
        Assert.Equal(expectedAge, memberValue.Age);
        Assert.Equal("DELTA", methodCallValue);
    }

    [Fact]
    public void GetExpressionValue_WhenUnsupportedExpressionProvided_ThrowsNotSupportedException()
    {
        var expression = Expression.New(typeof(TestModel));

        var method = typeof(PostgresDistributedCache)
            .GetMethod("GetExpressionValue", BindingFlags.NonPublic | BindingFlags.Static)!;

        var exception = Assert.Throws<TargetInvocationException>(() =>
            method.Invoke(null, new object[] { expression }));

        Assert.IsType<NotSupportedException>(exception.InnerException);
    }

    private static PostgresDistributedCache CreateSut()
    {
        return new PostgresDistributedCache(
            Microsoft.Extensions.Options.Options.Create(Options),
            new Mock<ILogger<PostgresDistributedCache>>().Object);
    }

    private static void SetConnectionEstablished(PostgresDistributedCache cache, bool value)
    {
        var flagProperty = typeof(PostgresDistributedCache)
            .GetProperty("IsConnectionEstablished", BindingFlags.Instance | BindingFlags.NonPublic)!;
        flagProperty.SetValue(cache, value);
    }

    private static string InvokeSchemaQuery(string methodName)
    {
        var method = typeof(PostgresDistributedCache)
            .GetMethod(methodName, BindingFlags.Static | BindingFlags.NonPublic);

        Assert.NotNull(method);

        return (string)method.Invoke(null, new object[] { "cache" })!;
    }
}
