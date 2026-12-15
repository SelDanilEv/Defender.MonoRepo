using System.Globalization;
using System.IO.Compression;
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
    private const int MaximumBundleFiles = 16;
    internal const int MaximumRequestBodyBytes = MaximumPayloadBytes + MaximumEnvelopeBytes;
    private static readonly TimeSpan RequestTimeout = TimeSpan.FromMinutes(5);
    private static readonly UTF8Encoding StrictUtf8 = new(false, true);
    private static readonly SemaphoreSlim UploadSlots = new(2, 2);
    private static readonly SemaphoreSlim RedeemSlots = new(4, 4);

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
            return Problem(
                StatusCodes.Status429TooManyRequests,
                "server_busy",
                "The server is handling other uploads right now. Wait a few seconds and try again.");
        }

        var timeout = CreateRequestTimeout(context.RequestAborted);
        var permitReleased = false;
        try
        {
            if (context.Request.ContentLength > MaximumRequestBodyBytes)
            {
                return PayloadTooLargeProblem();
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

            return RejectionProblem(result.Rejection);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            throw;
        }
        catch (OperationCanceledException)
        {
            return Problem(
                StatusCodes.Status503ServiceUnavailable,
                "upload_timeout",
                $"The upload did not finish within {RequestTimeout.TotalMinutes:0} minutes. Check your connection and try again.");
        }
        catch (RequestBodyTooLargeException)
        {
            return PayloadTooLargeProblem();
        }
        catch (UploadProblemException exception)
        {
            return Problem(exception.StatusCode, exception.Code, exception.Message);
        }
        catch (TransferValidationException exception)
        {
            return ValidationProblem(exception.Error);
        }
        catch (DecoderFallbackException)
        {
            return Problem(
                StatusCodes.Status400BadRequest,
                "invalid_text_encoding",
                "The text is not valid UTF-8. Save it as UTF-8 or send it as a file.");
        }
        catch (Exception exception) when (IsInvalidUpload(exception))
        {
            return Problem(
                StatusCodes.Status400BadRequest,
                "malformed_upload",
                "The upload was interrupted or malformed. Reload the page and try again.");
        }
        catch (NpgsqlException)
        {
            return DatabaseUnavailableProblem();
        }
        catch (TimeoutException)
        {
            return DatabaseUnavailableProblem();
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
            return Problem(
                StatusCodes.Status429TooManyRequests,
                "server_busy",
                "The server is handling other downloads right now. Wait a few seconds and try again.");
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
                return new ResponsePermitResult(
                    Problem(
                        StatusCodes.Status404NotFound,
                        "transfer_not_found",
                        "No active transfer matches this code. It may have expired, been used already (single-use), or been typed wrong."),
                    RedeemSlots,
                    timeout);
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
            return Problem(
                StatusCodes.Status503ServiceUnavailable,
                "download_timeout",
                $"The server could not prepare the transfer within {RequestTimeout.TotalMinutes:0} minutes. Try again.");
        }
        catch (RequestBodyTooLargeException)
        {
            return InvalidCodeProblem();
        }
        catch (Exception exception) when (IsInvalidRedeemRequest(exception))
        {
            return InvalidCodeProblem();
        }
        catch (DecoderFallbackException)
        {
            return Problem(
                StatusCodes.Status500InternalServerError,
                "stored_text_corrupt",
                "The stored text could not be decoded. Ask the sender to create a new transfer.");
        }
        catch (NpgsqlException)
        {
            return DatabaseUnavailableProblem();
        }
        catch (TimeoutException)
        {
            return DatabaseUnavailableProblem();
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
            throw new UploadProblemException(
                StatusCodes.Status400BadRequest,
                "invalid_content_type",
                "The upload must be sent as multipart/form-data. Use the web page form.");
        }

        var boundary = HeaderUtilities.RemoveQuotes(contentType.Boundary).Value;
        if (string.IsNullOrWhiteSpace(boundary) || boundary.Length > 128)
        {
            throw new UploadProblemException(
                StatusCodes.Status400BadRequest,
                "invalid_multipart_boundary",
                "The upload has a missing or oversized multipart boundary.");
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
        byte[]? message = null;
        var files = new List<(string Name, byte[] Payload)>();
        var payloadBytes = 0;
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
                throw new UploadProblemException(
                    StatusCodes.Status400BadRequest,
                    "invalid_multipart_section",
                    "One part of the upload has no valid form-data header.");
            }

            var name = HeaderUtilities.RemoveQuotes(disposition.Name).Value;
            if (name is null)
            {
                throw new UploadProblemException(
                    StatusCodes.Status400BadRequest,
                    "invalid_multipart_section",
                    "One part of the upload has no field name.");
            }

            if (name is "payload" or "file" or "message")
            {
                var fileName = ReadSectionFileName(disposition);
                var validPart = name switch
                {
                    "payload" => payload is null,
                    "file" => !string.IsNullOrEmpty(fileName) && files.Count < MaximumBundleFiles,
                    "message" => message is null,
                    _ => false,
                };
                if (!validPart)
                {
                    throw name switch
                    {
                        "payload" => new UploadProblemException(
                            StatusCodes.Status400BadRequest,
                            "duplicate_payload",
                            "The upload contains more than one payload."),
                        "file" when files.Count >= MaximumBundleFiles => new UploadProblemException(
                            StatusCodes.Status400BadRequest,
                            "too_many_files",
                            $"A transfer can contain at most {MaximumBundleFiles} files."),
                        "file" => new UploadProblemException(
                            StatusCodes.Status400BadRequest,
                            "file_name_missing",
                            "A file in the upload has no file name."),
                        _ => new UploadProblemException(
                            StatusCodes.Status400BadRequest,
                            "duplicate_message",
                            "The upload contains more than one text message."),
                    };
                }

                var bytes = await ReadBoundedBytesAsync(
                    section.Body, MaximumPayloadBytes - payloadBytes, cancellationToken);
                payloadBytes += bytes.Length;
                switch (name)
                {
                    case "payload":
                        payload = bytes;
                        payloadFileName = fileName;
                        break;
                    case "file":
                        files.Add((SanitizeFileName(fileName), bytes));
                        break;
                    case "message":
                        message = bytes;
                        break;
                }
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
                    throw new UploadProblemException(
                        StatusCodes.Status400BadRequest,
                        "unexpected_field",
                        $"The upload has an unknown or repeated field: {DescribeFieldName(name)}.");
            }
        }

        var transferMode = mode switch
        {
            null or "single" => TransferMode.SingleUse,
            "multi" => TransferMode.MultiUse,
            _ => throw new UploadProblemException(
                StatusCodes.Status400BadRequest,
                "invalid_mode",
                "The usage mode must be \"single\" (once) or \"multi\" (more than once)."),
        };
        var ttl = ttlMinutes is null
            ? TimeSpan.FromMinutes(15)
            : int.TryParse(ttlMinutes, NumberStyles.None, CultureInfo.InvariantCulture, out var value)
                ? TimeSpan.FromMinutes(value)
                : throw new UploadProblemException(
                    StatusCodes.Status400BadRequest,
                    "invalid_ttl",
                    "The expiry must be a whole number of minutes.");

        if (kind == "bundle" && payload is null)
        {
            return await CreateBundleAsync(files, message, transferMode, ttl, cancellationToken);
        }

        if (payload is null || files.Count != 0 || message is not null)
        {
            throw new UploadProblemException(
                StatusCodes.Status400BadRequest,
                "missing_payload",
                "The upload has no content. Choose a file or enter some text.");
        }

        return kind switch
        {
            "text" => new TransferUpload(TransferKind.Text, null, transferMode, TrimText(payload), ttl),
            "file" when payloadFileName is not null => new TransferUpload(
                TransferKind.File, SanitizeFileName(payloadFileName), transferMode, payload, ttl),
            "file" => throw new UploadProblemException(
                StatusCodes.Status400BadRequest,
                "file_name_missing",
                "The uploaded file has no file name."),
            _ => throw new UploadProblemException(
                StatusCodes.Status400BadRequest,
                "invalid_kind",
                "The transfer type must be text, file or bundle."),
        };
    }

    private static byte[] TrimText(byte[] payload)
    {
        var text = StrictUtf8.GetString(payload);
        var trimmed = text.AsSpan().Trim();
        return trimmed.Length == text.Length ? payload : StrictUtf8.GetBytes(trimmed.ToString());
    }

    private static async Task<TransferUpload> CreateBundleAsync(
        List<(string Name, byte[] Payload)> files,
        byte[]? message,
        TransferMode mode,
        TimeSpan ttl,
        CancellationToken cancellationToken)
    {
        var text = message is null ? [] : TrimText(message);
        if (files.Count == 0)
        {
            if (text.Length == 0)
            {
                throw new UploadProblemException(
                    StatusCodes.Status400BadRequest,
                    "empty_transfer",
                    "Add a file or enter some text before creating a code.");
            }

            return new TransferUpload(TransferKind.Text, null, mode, text, ttl);
        }

        if (files.Count == 1 && text.Length == 0)
        {
            var file = files[0];
            return new TransferUpload(TransferKind.File, file.Name, mode, file.Payload, ttl);
        }

        var timestamp = DateTimeOffset.UtcNow.ToString("yyyyMMdd_HHmmss", CultureInfo.InvariantCulture);
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        using var output = new MemoryStream();
        using (var archive = new ZipArchive(output, ZipArchiveMode.Create, leaveOpen: true))
        {
            if (text.Length > 0)
            {
                var messageName = $"message_{timestamp}.txt";
                names.Add(messageName);
                await WriteZipEntryAsync(archive, messageName, text, cancellationToken);
            }

            foreach (var file in files)
            {
                var name = file.Name.Replace('*', '_').Replace('?', '_');
                var extension = Path.GetExtension(name);
                var stem = Path.GetFileNameWithoutExtension(name);
                var uniqueName = name;
                for (var suffix = 2; !names.Add(uniqueName); suffix++)
                {
                    uniqueName = $"{stem} ({suffix}){extension}";
                }

                await WriteZipEntryAsync(archive, uniqueName, file.Payload, cancellationToken);
            }
        }

        if (output.Length >= MaximumPayloadBytes)
        {
            throw new RequestBodyTooLargeException();
        }

        return new TransferUpload(TransferKind.File, $"exchange_{timestamp}.zip", mode, output.ToArray(), ttl);
    }

    private static async Task WriteZipEntryAsync(
        ZipArchive archive, string name, byte[] payload, CancellationToken cancellationToken)
    {
        var entry = archive.CreateEntry(name, CompressionLevel.Fastest);
        await using var stream = await entry.OpenAsync(cancellationToken);
        await stream.WriteAsync(payload, cancellationToken);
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

    private static string DescribeFieldName(string name) =>
        name.Length <= 32 && name.All(character => char.IsAsciiLetterOrDigit(character) || character is '_' or '-')
            ? name
            : "(invalid name)";

    private static IResult Problem(int statusCode, string code, string message) =>
        Results.Json(new ErrorResponse(code, message), statusCode: statusCode);

    private static IResult PayloadTooLargeProblem() => Problem(
        StatusCodes.Status413PayloadTooLarge,
        "payload_too_large",
        $"The transfer is larger than the {MaximumPayloadBytes / (1024 * 1024)} MB limit. Remove a file or send less data.");

    private static IResult InvalidCodeProblem() => Problem(
        StatusCodes.Status400BadRequest,
        "invalid_code",
        "The code must be exactly four digits.");

    private static IResult DatabaseUnavailableProblem() => Problem(
        StatusCodes.Status503ServiceUnavailable,
        "storage_unavailable",
        "The server cannot reach its storage right now. Nothing was lost on your side. Try again in a minute.");

    private static IResult ValidationProblem(TransferValidationError error) => error switch
    {
        TransferValidationError.PayloadTooLarge => PayloadTooLargeProblem(),
        TransferValidationError.TimeToLiveOutOfRange => Problem(
            StatusCodes.Status400BadRequest,
            "ttl_out_of_range",
            "The expiry must be between 1 minute and 24 hours (1440 minutes)."),
        TransferValidationError.InvalidKind => Problem(
            StatusCodes.Status400BadRequest,
            "invalid_kind",
            "The transfer type is not supported."),
        _ => Problem(
            StatusCodes.Status400BadRequest,
            "invalid_mode",
            "The usage mode is not supported."),
    };

    private static IResult RejectionProblem(TransferCreateRejection? rejection) => rejection switch
    {
        TransferCreateRejection.ReservedCodeLimit => Problem(
            StatusCodes.Status503ServiceUnavailable,
            "codes_exhausted",
            "All transfer codes are in use. Try again after some transfers are received or expire."),
        TransferCreateRejection.ReservedPayloadLimit => Problem(
            StatusCodes.Status503ServiceUnavailable,
            "storage_full",
            "Server storage is full with other transfers. Try a smaller upload or try again after some are received or expire."),
        TransferCreateRejection.AcceptedPayloadLimit => Problem(
            StatusCodes.Status429TooManyRequests,
            "hourly_quota_reached",
            "The hourly upload quota of the whole service is used up. Try again within the next hour."),
        _ => DatabaseUnavailableProblem(),
    };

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

    private sealed record ErrorResponse(string Error, string Message);

    private sealed class UploadProblemException(int statusCode, string code, string message) : Exception(message)
    {
        public int StatusCode { get; } = statusCode;

        public string Code { get; } = code;
    }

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
