# Defender Data Exchange Service

Defender Data Exchange transfers short-lived text and files by four-digit code. Transfers can allow single or multiple redemptions.

## Limits

- Payload: 25 MiB per transfer (a bundle counts all files plus text, and its ZIP must also stay under 25 MiB).
- Expiry: 1 minute to 24 hours (1440 minutes), default 15 minutes. Cleanup deletes a transfer only after it expires.
- Storage caps: 512 MiB of stored payloads at once, 256 MiB accepted per hour, 50 active codes.
- Concurrency: 2 uploads and 4 downloads at once per instance, 5 minute request timeout.
- Failed requests return JSON `{ "error": "<code>", "message": "<explanation>" }`. The UI shows `message` and the HTTP status.

Migration `002_larger_payloads_longer_ttl.sql` raises the database CHECK limits. Run `migrate` before starting the new image.

## Build and test

```bash
dotnet restore src/Defender.ExchangeService/Defender.ExchangeService.sln --locked-mode
dotnet test src/Defender.ExchangeService/Defender.ExchangeService.sln --no-restore
docker build -f src/Defender.ExchangeService/Dockerfile -t defender.exchange:local src
```

Image listens on port `8080` as UID `10001`. The entrypoint runs the WebApi DLL and passes arguments through. Use `migrate` for the one-shot schema job.

## Local development

Set `ConnectionStrings__Exchange` to a local disposable PostgreSQL database. Run migration, then start the API:

```bash
export ConnectionStrings__Exchange="${EXCHANGE_LOCAL_CONNECTION_STRING:?Set a local disposable database connection string}"
dotnet run --project src/Defender.ExchangeService/src/WebApi/WebApi.csproj -- migrate
dotnet run --project src/Defender.ExchangeService/src/WebApi/WebApi.csproj
```

Production uses separate runtime and migration env files. Follow [deploy/README.md](deploy/README.md) for that flow.

## Routes

- `POST /api/transfers`: create a text or file transfer.
- `POST /api/transfers/redeem`: redeem a code.
- `GET /`, `GET /assets/site.css`, `GET /assets/site.js` and `GET /assets/icon.svg`: serve the UI. `/#send` and `/#receive` open the matching tab.
- `GET /health/live` and `GET /health/ready`: private health probes.

The service uses `ConnectionStrings__Exchange`. See [deploy/README.md](deploy/README.md) for the offline HomeServer package, database roles, proxy routes, firewall examples, rollout, recovery, and monitoring.
