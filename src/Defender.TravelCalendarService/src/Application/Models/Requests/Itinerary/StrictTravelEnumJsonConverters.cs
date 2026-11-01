using System.Text.Json;
using System.Text.Json.Serialization;

namespace Defender.TravelCalendarService.Application.Models.Requests.Itinerary;

public sealed class StrictTravelEnumJsonConverter<TEnum> : JsonConverter<TEnum>
    where TEnum : struct, Enum
{
    private static readonly HashSet<string> Names = new(Enum.GetNames<TEnum>(), StringComparer.Ordinal);

    public override TEnum Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
        => Parse(ref reader);

    public override void Write(Utf8JsonWriter writer, TEnum value, JsonSerializerOptions options)
        => WriteValue(writer, value);

    internal static TEnum Parse(ref Utf8JsonReader reader)
    {
        if (reader.TokenType != JsonTokenType.String)
        {
            throw new JsonException($"Expected a string for {typeof(TEnum).Name}.");
        }

        var name = reader.GetString();
        if (name is null || !Names.Contains(name))
        {
            throw new JsonException($"Unknown {typeof(TEnum).Name} value.");
        }

        return Enum.Parse<TEnum>(name, ignoreCase: false);
    }

    internal static void WriteValue(Utf8JsonWriter writer, TEnum value)
    {
        var name = value.ToString();
        if (!Names.Contains(name))
        {
            throw new JsonException($"Unknown {typeof(TEnum).Name} value.");
        }

        writer.WriteStringValue(name);
    }
}

public sealed class StrictNullableTravelEnumJsonConverter<TEnum> : JsonConverter<TEnum?>
    where TEnum : struct, Enum
{
    public override TEnum? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
        => reader.TokenType == JsonTokenType.Null
            ? null
            : StrictTravelEnumJsonConverter<TEnum>.Parse(ref reader);

    public override void Write(Utf8JsonWriter writer, TEnum? value, JsonSerializerOptions options)
    {
        if (value is null)
        {
            writer.WriteNullValue();
            return;
        }

        StrictTravelEnumJsonConverter<TEnum>.WriteValue(writer, value.Value);
    }
}
