using Defender.BudgetTracker.Domain.Enums;

namespace Defender.BudgetTracker.Domain.Entities.Position;

public static class PositionTags
{
    public static List<string> Normalize(
        IEnumerable<string>? tags,
        Currency currency,
        Currency? previousCurrency = null)
    {
        var currencyCode = currency == Currency.Unknown ? null : currency.ToString();
        var removedCode = previousCurrency is { } previous && previous != currency && previous != Currency.Unknown
            ? previous.ToString()
            : null;
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var result = new List<string>();

        // Currency goes last so an existing spelling of the code wins.
        foreach (var candidate in (tags ?? []).Append(currencyCode))
        {
            var tag = candidate?.Trim();

            if (string.IsNullOrEmpty(tag) || string.Equals(tag, removedCode, StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            if (seen.Add(tag))
            {
                result.Add(tag);
            }
        }

        result.Sort(StringComparer.OrdinalIgnoreCase);

        return result;
    }
}
