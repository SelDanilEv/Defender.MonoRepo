using Defender.BudgetTracker.Domain.Entities.Position;
using Defender.BudgetTracker.Domain.Enums;

namespace Defender.BudgetTracker.Tests.Domain;

public class PositionTagsTests
{
    [Fact]
    public void Normalize_WhenTagsUnsorted_ReturnsOrdinalIgnoreCaseOrder()
    {
        var result = PositionTags.Normalize(["_x", "B", "a"], Currency.PLN);

        Assert.Equal(["a", "B", "PLN", "_x"], result);
    }

    [Fact]
    public void Normalize_WhenDuplicatesDifferByCase_KeepsFirstSpelling()
    {
        var result = PositionTags.Normalize(["Food", "food", "FOOD"], Currency.PLN);

        Assert.Equal(["Food", "PLN"], result);
    }

    [Fact]
    public void Normalize_WhenWhitespaceOrEmpty_TrimsAndDrops()
    {
        var result = PositionTags.Normalize(["  rent ", "", "   "], Currency.PLN);

        Assert.Equal(["PLN", "rent"], result);
    }

    [Fact]
    public void Normalize_WhenCurrencyTagMissing_AddsCurrencyCode()
    {
        var result = PositionTags.Normalize([], Currency.USD);

        Assert.Equal(["USD"], result);
    }

    [Fact]
    public void Normalize_WhenCurrencyTagDiffersByCase_DoesNotAddDuplicate()
    {
        var result = PositionTags.Normalize(["pln"], Currency.PLN);

        Assert.Equal(["pln"], result);
    }

    [Fact]
    public void Normalize_WhenPreviousCurrencyDiffers_RemovesPreviousCurrencyTag()
    {
        var result = PositionTags.Normalize(["PLN", "food"], Currency.USD, Currency.PLN);

        Assert.Equal(["food", "USD"], result);
    }

    [Fact]
    public void Normalize_WhenPreviousCurrencyEqualsCurrent_KeepsCurrencyTag()
    {
        var result = PositionTags.Normalize(["PLN", "food"], Currency.PLN, Currency.PLN);

        Assert.Equal(["food", "PLN"], result);
    }

    [Fact]
    public void Normalize_WhenCurrencyUnknown_DoesNotAddUnknownTag()
    {
        var result = PositionTags.Normalize(["a"], Currency.Unknown);

        Assert.Equal(["a"], result);
    }

    [Fact]
    public void Normalize_WhenTagsNull_ReturnsOnlyCurrencyTag()
    {
        var result = PositionTags.Normalize(null, Currency.EUR);

        Assert.Equal(["EUR"], result);
    }

    [Fact]
    public void Normalize_WhenCalled_DoesNotMutateInput()
    {
        var input = new List<string> { "b", " A ", "b" };

        var result = PositionTags.Normalize(input, Currency.PLN);

        Assert.Equal(["b", " A ", "b"], input);
        Assert.NotSame(input, result);
    }
}
