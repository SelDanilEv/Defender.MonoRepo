# Defender Data Exchange Service

Defender Data Exchange transfers short-lived text and files by four-digit code. Transfers can allow single or multiple redemptions.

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
