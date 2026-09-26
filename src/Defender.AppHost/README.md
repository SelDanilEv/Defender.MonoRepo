# Local Aspire stack

Run Defender Portal and local services with .NET Aspire. Setup is local development only. It binds app endpoints to loopback and starts local containers. It does not deploy or publish anything.

## Prerequisites

- .NET 10 SDK.
- Docker Desktop with its Linux container engine running.
- Node.js and npm, for Portal React UI and MCP.
- Local secrets at `secrets/secrets.local.list` in repository root.

Aspire CLI is optional for documented `dotnet run` launch. Install it with [official Aspire CLI setup](https://learn.microsoft.com/dotnet/aspire/cli/overview) and confirm `aspire --version` works only when using `aspire run`.

## Start

From repository root, run:

```powershell
dotnet run --project src/Defender.AppHost/Defender.AppHost.csproj
```

First launch restores and builds projects, pulls Docker images, and creates named local data volumes. Wait for resources to become healthy, then open Dashboard URL printed in console.

Managed worktrees omit ignored local secret files. Set `DEFENDER_LOCAL_SECRETS_FILE` to absolute path of local checkout secret file before launch:

```powershell
$env:DEFENDER_LOCAL_SECRETS_FILE = 'E:\MyApps\Defender.MonoRepo\secrets\secrets.local.list'
dotnet run --project src/Defender.AppHost/Defender.AppHost.csproj
```

AppHost uses `secrets/secrets.local.list` under repository root by default when file exists. Never commit file or paste values into console output.

`Defender_App_SecretsEncryptionKey` remains required for Mongo secret decryption. AppHost uses supplied `Defender_App_JwtSecret` when present. Otherwise, it generates one shared ephemeral JWT key per AppHost run and injects it into JWT services. New run gets new key. AppHost injects optional secrets only into owning services.

## Local endpoints

| Service | Local port | Check |
|---|---:|---|
| IdentityService | 47050 | `GET /health/ready` |
| UserManagementService | 47051 | `GET /health/ready` |
| NotificationService | 47052 | `GET /health/ready` |
| Portal API | 47053 | `GET /health/ready` |
| Portal React UI | 47054 | `GET /` |
| JobSchedulerService | 47057 | `GET /health/ready` |
| WalletService | 47058 | `GET /health/ready` |
| GeneralTestingService | 47059 | `GET /health/ready` |
| RiskGamesService | 47060 | `GET /health/ready` |
| BudgetTracker | 47061 | `GET /health/ready` |
| PersonalFoodAdvisor | 47062 | `GET /health/ready` |
| HealthCareService | 47063 | `GET /health/ready` |
| TravelCalendarService | 47064 | `GET /health/ready` |
| CarService | 47065 | `GET /health/ready` |
| Portal MCP | 47056 | `GET /health/ready` |

Use `powershell -NoProfile -File scripts/verify-aspire.ps1` to check all 13 API readiness endpoints, React UI, and MCP readiness. It checks loopback only.

## Stop and restart

Press `Ctrl+C` once and wait for AppHost to exit. Rerun same `dotnet run` command to restart. Aspire stops managed processes and containers. Named database volumes persist between runs.

Stop Compose local profile before launch. Compose and Aspire publish overlapping app ports; MongoDB uses host port `27017`. Stop Compose stack with:

```powershell
docker compose -f src/docker-compose.yml --profile local down
```
