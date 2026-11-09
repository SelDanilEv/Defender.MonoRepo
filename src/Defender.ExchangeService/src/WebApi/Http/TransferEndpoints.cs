using System.Globalization;
using System.Text;
using System.Text.Json;
using Defender.ExchangeService.Application;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Net.Http.Headers;
using Npgsql;

namespace Defender.ExchangeService.WebApi.Http;

internal static class TransferEndpoints
{
    private const int MaximumPayloadBytes = TransferRules.MaximumPayloadBytes;
    private const int MaximumEnvelopeBytes = 64 * 1024;
    private const int MaximumMetadataBytes = 32 * 1024;
    private const int MaximumRedeemBodyBytes = 1024;
    private const int MaximumMultipartHeaderBytes = 4096;
    internal const int MaximumRequestBodyBytes = MaximumPayloadBytes + MaximumEnvelopeBytes;
    private static readonly TimeSpan RequestTimeout = TimeSpan.FromSeconds(60);
    private static readonly UTF8Encoding StrictUtf8 = new(false, true);
    private static readonly SemaphoreSlim UploadSlots = new(4, 4);
    private static readonly SemaphoreSlim RedeemSlots = new(8, 8);

    public static IEndpointRouteBuilder MapTransferEndpoints(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapPost("/api/transfers", CreateTransferAsync);
        endpoints.MapPost("/api/transfers/redeem", RedeemTransferAsync);
        endpoints.MapGet("/health/live", () => Results.Ok());
        endpoints.MapGet("/health/ready", CheckReadinessAsync);
        return endpoints;
    }

    private static async Task<IResult> CreateTransferAsync(HttpContext context, ITransferStore store)
    {
        if (!UploadSlots.Wait(0))
        {
            return Results.StatusCode(StatusCodes.Status429TooManyRequests);
        }

        var timeout = CreateRequestTimeout(context.RequestAborted);
        var permitReleased = false;
        try
        {
            if (context.Request.ContentLength > MaximumRequestBodyBytes)
            {
                return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);
            }

            var upload = await ReadUploadAsync(context, timeout.Token);
            TransferRules.Validate(upload);
            var result = await store.CreateAsync(upload, timeout.Token);
            if (result.Succeeded)
            {
                var response = Results.Json(
                    new CreateTransferResponse(result.Code!, result.ExpiresAtUtc!.Value),
                    statusCode: StatusCodes.Status201Created);
                permitReleased = true;
                return new ResponsePermitResult(response, UploadSlots, timeout);
            }

            return result.Rejection switch
            {
                TransferCreateRejection.ReservedCodeLimit => Results.StatusCode(StatusCodes.Status503ServiceUnavailable),
                TransferCreateRejection.ReservedPayloadLimit => Results.StatusCode(StatusCodes.Status503ServiceUnavailable),
                TransferCreateRejection.AcceptedPayloadLimit => Results.StatusCode(StatusCodes.Status429TooManyRequests),
                _ => Results.StatusCode(StatusCodes.Status503ServiceUnavailable),
            };
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            throw;
        }
        catch (OperationCanceledException)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }
        catch (RequestBodyTooLargeException)
        {
            return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);
        }
        catch (TransferValidationException exception)
        {
            return Results.StatusCode(exception.Error == TransferValidationError.PayloadTooLarge
                ? StatusCodes.Status413PayloadTooLarge
                : StatusCodes.Status400BadRequest);
        }
        catch (Exception exception) when (IsInvalidUpload(exception))
        {
            return Results.StatusCode(StatusCodes.Status400BadRequest);
        }
        catch (NpgsqlException)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }
        catch (TimeoutException)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }
        finally
        {
            if (!permitReleased)
            {
                timeout.Dispose();
                UploadSlots.Release();
            }
        }
    }

    private static async Task<IResult> RedeemTransferAsync(HttpContext context, ITransferStore store)
    {
        if (!RedeemSlots.Wait(0))
        {
            return Results.StatusCode(StatusCodes.Status429TooManyRequests);
        }

        var timeout = CreateRequestTimeout(context.RequestAborted);
        var permitReleased = false;
        try
        {
            var code = await ReadRedeemCodeAsync(context, timeout.Token);
            var payload = await store.RedeemAsync(code, timeout.Token);
            if (payload is null)
            {
                permitReleased = true;
                return new ResponsePermitResult(Results.NotFound(), RedeemSlots, timeout);
            }

            if (payload.Kind == TransferKind.Text)
            {
                var text = StrictUtf8.GetString(payload.Payload);
                var response = Results.Text(text, "text/plain; charset=utf-8", StrictUtf8);
                permitReleased = true;
                return new ResponsePermitResult(response, RedeemSlots, timeout);
            }

            if (payload.Kind == TransferKind.File)
            {
                var response = Results.File(
                    payload.Payload,
                    "application/octet-stream",
                    SanitizeFileName(payload.FileName));
                permitReleased = true;
                return new ResponsePermitResult(response, RedeemSlots, timeout);
            }

            permitReleased = true;
            return new ResponsePermitResult(Results.NotFound(), RedeemSlots, timeout);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            throw;
        }
        catch (OperationCanceledException)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }
        catch (RequestBodyTooLargeException)
        {
            return Results.StatusCode(StatusCodes.Status400BadRequest);
        }
        catch (Exception exception) when (IsInvalidRedeemRequest(exception))
        {
            return Results.StatusCode(StatusCodes.Status400BadRequest);
        }
        catch (DecoderFallbackException)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }
        catch (NpgsqlException)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }
        catch (TimeoutException)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }
        finally
        {
            if (!permitReleased)
            {
                timeout.Dispose();
                RedeemSlots.Release();
            }
        }
    }

    private static async Task<IResult> CheckReadinessAsync(HttpContext context, ITransferStore store)
    {
        if (context.RequestServices.GetRequiredService<IHostApplicationLifetime>().ApplicationStopping.IsCancellationRequested)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }

        using var timeout = CreateRequestTimeout(context.RequestAborted);
        try
        {
            return await store.CheckHealthAsync(timeout.Token)
                ? Results.Ok()
                : Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception exception) when (exception is OperationCanceledException or NpgsqlException or TimeoutException)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }
    }

    private static async Task<TransferUpload> ReadUploadAsync(HttpContext context, CancellationToken cancellationToken)
    {
        if (!MediaTypeHeaderValue.TryParse(context.Request.ContentType, out var contentType)
            || !contentType.MediaType.Equals("multipart/form-data", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidDataException();
        }

        var boundary = HeaderUtilities.RemoveQuotes(contentType.Boundary).Value;
        if (string.IsNullOrWhiteSpace(boundary) || boundary.Length > 128)
        {
            throw new InvalidDataException();
        }

        using var boundedBody = new RequestBodyLimitStream(context.Request.Body, MaximumRequestBodyBytes);
        var reader = new MultipartReader(boundary, boundedBody)
        {
            HeadersCountLimit = 8,
            HeadersLengthLimit = MaximumMultipartHeaderBytes,
            BodyLengthLimit = MaximumPayloadBytes + 1,
        };
        byte[]? payload = null;
        string? payloadFileName = null;
        string? kind = null;
        string? mode = null;
        string? ttlMinutes = null;
        var seenPayload = false;
        var metadataBytes = 0;
        while (true)
        {
            var section = await reader.ReadNextSectionAsync(cancellationToken);
            if (section is null)
            {
                break;
            }

            var sectionHeaders = section.Headers;
            var contentDisposition = sectionHeaders is not null
                && sectionHeaders.TryGetValue(HeaderNames.ContentDisposition, out var headerValues)
                ? headerValues.ToString()
                : null;
            if (!ContentDispositionHeaderValue.TryParse(contentDisposition, out var disposition)
                || disposition is null
                || !disposition.DispositionType.Equals("form-data", StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidDataException();
            }

            var name = HeaderUtilities.RemoveQuotes(disposition.Name).Value;
            if (name is null)
            {
                throw new InvalidDataException();
            }

            if (name.Equals("payload", StringComparison.Ordinal))
            {
                if (seenPayload)
                {
                    throw new InvalidDataException();
                }
                seenPayload = true;
                payload = await ReadBoundedBytesAsync(section.Body, MaximumPayloadBytes, cancellationToken);
                payloadFileName = ReadSectionFileName(disposition);
                continue;
            }

            var maximumRemainingMetadataBytes = MaximumMetadataBytes - metadataBytes;
            if (maximumRemainingMetadataBytes < 0)
            {
                throw new RequestBodyTooLargeException();
            }

            var metadata = StrictUtf8.GetString(
                await ReadBoundedBytesAsync(section.Body, maximumRemainingMetadataBytes, cancellationToken));
            metadataBytes += StrictUtf8.GetByteCount(metadata);

            switch (name)
            {
                case "kind" when kind is null:
                    kind = metadata;
                    break;
                case "mode" when mode is null:
                    mode = metadata;
                    break;
                case "ttlMinutes" when ttlMinutes is null:
                    ttlMinutes = metadata;
                    break;
                default:
                    throw new InvalidDataException();
            }
        }

        if (!seenPayload || payload is null || kind is null)
        {
            throw new InvalidDataException();
        }

        var transferKind = kind switch
        {
            "text" => TransferKind.Text,
            "file" => TransferKind.File,
            _ => throw new InvalidDataException(),
        };
        var transferMode = mode switch
        {
            null or "single" => TransferMode.SingleUse,
            "multi" => TransferMode.MultiUse,
            _ => throw new InvalidDataException(),
        };
        var ttl = ttlMinutes is null
            ? TimeSpan.FromMinutes(15)
            : int.TryParse(ttlMinutes, NumberStyles.None, CultureInfo.InvariantCulture, out var value)
                ? TimeSpan.FromMinutes(value)
                : throw new InvalidDataException();

        if (transferKind == TransferKind.Text)
        {
            _ = StrictUtf8.GetCharCount(payload);
        }
        else if (payloadFileName is null)
        {
            throw new InvalidDataException();
        }

        var upload = new TransferUpload(
            transferKind,
            transferKind == TransferKind.File ? SanitizeFileName(payloadFileName) : null,
            transferMode,
            payload,
            ttl);
        TransferRules.Validate(upload);
        return upload;
    }

    private static async Task<string> ReadRedeemCodeAsync(HttpContext context, CancellationToken cancellationToken)
    {
        if (!MediaTypeHeaderValue.TryParse(context.Request.ContentType, out var contentType)
            || !contentType.MediaType.Equals("application/json", StringComparison.OrdinalIgnoreCase)
            || context.Request.ContentLength > MaximumRedeemBodyBytes)
        {
            throw new InvalidDataException();
        }

        var bytes = await ReadBoundedBytesAsync(context.Request.Body, MaximumRedeemBodyBytes, cancellationToken);
        using var document = JsonDocument.Parse(bytes, new JsonDocumentOptions { MaxDepth = 4 });
        if (document.RootElement.ValueKind != JsonValueKind.Object)
        {
            throw new InvalidDataException();
        }

        var codeProperties = document.RootElement.EnumerateObject()
            .Where(property => property.NameEquals("code"))
            .ToArray();
        if (codeProperties.Length != 1 || codeProperties[0].Value.ValueKind != JsonValueKind.String)
        {
            throw new InvalidDataException();
        }

        var code = codeProperties[0].Value.GetString();
        if (code is null || code.Length != 4 || code.Any(character => character is < '0' or > '9'))
        {
            throw new InvalidDataException();
        }

        return code;
    }

    private static async Task<byte[]> ReadBoundedBytesAsync(
        Stream source,
        int maximumBytes,
        CancellationToken cancellationToken)
    {
        using var destination = new MemoryStream();
        var buffer = new byte[16 * 1024];
        while (true)
        {
            var remaining = maximumBytes - (int)destination.Length;
            var readSize = Math.Min(buffer.Length, remaining + 1);
            var read = await source.ReadAsync(buffer.AsMemory(0, readSize), cancellationToken);
            if (read == 0)
            {
                return destination.ToArray();
            }
            if (read > remaining)
            {
                throw new RequestBodyTooLargeException();
            }

            destination.Write(buffer, 0, read);
        }
    }

    private static string? ReadSectionFileName(ContentDispositionHeaderValue disposition)
    {
        var encodedName = HeaderUtilities.RemoveQuotes(disposition.FileNameStar).Value;
        if (encodedName is not null)
        {
            return Uri.UnescapeDataString(encodedName);
        }

        return HeaderUtilities.RemoveQuotes(disposition.FileName).Value;
    }

    private static string SanitizeFileName(string? fileName)
    {
        var leafName = (fileName ?? string.Empty).Replace('\\', '/').Split('/').LastOrDefault() ?? string.Empty;
        var safeName = new string(leafName
            .Where(character => !char.IsControl(character)
                && character is not '/' and not '\\' and not ':' and not '"' and not '<' and not '>' and not '|')
            .ToArray())
            .Trim()
            .TrimEnd('.', ' ');
        if (safeName.Length > 180)
        {
            safeName = safeName[..180];
        }

        return safeName is "" or "." or ".." ? "download" : safeName;
    }

    private static bool IsInvalidUpload(Exception exception) => exception is InvalidDataException
        or IOException
        or DecoderFallbackException
        or FormatException
        or OverflowException
        or BadHttpRequestException;

    private static bool IsInvalidRedeemRequest(Exception exception) => exception is InvalidDataException
        or JsonException
        or FormatException
        or BadHttpRequestException;

    private static CancellationTokenSource CreateRequestTimeout(CancellationToken requestAborted)
    {
        var timeout = CancellationTokenSource.CreateLinkedTokenSource(requestAborted);
        timeout.CancelAfter(RequestTimeout);
        return timeout;
    }

    private sealed record CreateTransferResponse(string Code, DateTimeOffset ExpiresAt);

    internal sealed class ResponsePermitResult(
        IResult result,
        SemaphoreSlim permit,
        CancellationTokenSource timeout) : IResult
    {
        public async Task ExecuteAsync(HttpContext httpContext)
        {
            using var abortOnTimeout = timeout.Token.Register(httpContext.Abort);
            try
            {
                await result.ExecuteAsync(httpContext);
            }
            finally
            {
                timeout.Dispose();
                permit.Release();
            }
        }
    }

    private sealed class RequestBodyTooLargeException : Exception
    {
    }

    private sealed class RequestBodyLimitStream(Stream inner, long maximumBytes) : Stream
    {
        private long _bytesRead;

        public override bool CanRead => true;

        public override bool CanSeek => false;

        public override bool CanWrite => false;

        public override long Length => throw new NotSupportedException();

        public override long Position
        {
            get => _bytesRead;
            set => throw new NotSupportedException();
        }

        public override void Flush()
        {
        }

        public override int Read(byte[] buffer, int offset, int count) => Read(buffer.AsSpan(offset, count));

        public override int Read(Span<byte> buffer)
        {
            if (_bytesRead >= maximumBytes)
            {
                throw new RequestBodyTooLargeException();
            }

            var read = inner.Read(buffer[..(int)Math.Min(buffer.Length, maximumBytes - _bytesRead)]);
            _bytesRead += read;
            return read;
        }

        public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            if (_bytesRead >= maximumBytes)
            {
                var probe = new byte[1];
                var extra = await inner.ReadAsync(probe.AsMemory(), cancellationToken);
                if (extra > 0)
                {
                    throw new RequestBodyTooLargeException();
                }
                return 0;
            }

            var read = await inner.ReadAsync(
                buffer[..(int)Math.Min(buffer.Length, maximumBytes - _bytesRead)],
                cancellationToken);
            _bytesRead += read;
            return read;
        }

        public override Task<int> ReadAsync(
            byte[] buffer,
            int offset,
            int count,
            CancellationToken cancellationToken) =>
            ReadAsync(buffer.AsMemory(offset, count), cancellationToken).AsTask();

        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();

        public override void SetLength(long value) => throw new NotSupportedException();

        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();

        protected override void Dispose(bool disposing)
        {
            base.Dispose(disposing);
        }
    }
}
