using MongoDB.Bson;
using MongoDB.Bson.IO;
using MongoDB.Bson.Serialization;
using MongoDB.Bson.Serialization.Serializers;

namespace Defender.TravelCalendarService.Domain.Serialization;

public sealed class OffsetDateTimeSerializer : SerializerBase<DateTimeOffset>
{
    private const string UtcElement = "utc";
    private const string OffsetMinutesElement = "offsetMinutes";

    public override void Serialize(BsonSerializationContext context, BsonSerializationArgs args, DateTimeOffset value)
    {
        var writer = context.Writer;
        writer.WriteStartDocument();
        writer.WriteDateTime(UtcElement, BsonUtils.ToMillisecondsSinceEpoch(value.UtcDateTime));
        writer.WriteInt32(OffsetMinutesElement, (int)value.Offset.TotalMinutes);
        writer.WriteEndDocument();
    }

    public override DateTimeOffset Deserialize(BsonDeserializationContext context, BsonDeserializationArgs args)
    {
        var reader = context.Reader;
        long? utcMilliseconds = null;
        var offsetMinutes = 0;
        reader.ReadStartDocument();
        while (reader.ReadBsonType() != BsonType.EndOfDocument)
        {
            switch (reader.ReadName())
            {
                case UtcElement:
                    utcMilliseconds = reader.ReadDateTime();
                    break;
                case OffsetMinutesElement:
                    offsetMinutes = reader.ReadInt32();
                    break;
                default:
                    reader.SkipValue();
                    break;
            }
        }

        reader.ReadEndDocument();
        var instant = DateTimeOffset.FromUnixTimeMilliseconds(utcMilliseconds ?? throw new FormatException("Missing 'utc' element."));
        return instant.ToOffset(TimeSpan.FromMinutes(offsetMinutes));
    }
}

public sealed class NullableOffsetDateTimeSerializer : SerializerBase<DateTimeOffset?>
{
    private static readonly OffsetDateTimeSerializer Inner = new();

    public override void Serialize(BsonSerializationContext context, BsonSerializationArgs args, DateTimeOffset? value)
    {
        if (value is null)
        {
            context.Writer.WriteNull();
            return;
        }

        Inner.Serialize(context, args, value.Value);
    }

    public override DateTimeOffset? Deserialize(BsonDeserializationContext context, BsonDeserializationArgs args)
    {
        if (context.Reader.CurrentBsonType == BsonType.Null)
        {
            context.Reader.ReadNull();
            return null;
        }

        return Inner.Deserialize(context, args);
    }
}
