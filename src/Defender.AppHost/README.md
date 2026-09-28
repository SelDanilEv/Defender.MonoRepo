# Local Aspire stack

Run Defender Portal and local services with .NET Aspire. Setup is local development only. It binds app endpoints to loopback and starts local containers. It does not deploy or publish anything.

## Prerequisites

- .NET 10 SDK.
- Docker Desktop with its Linux container engine running.
- Node.js and npm, for Portal React UI and MCP.
- Local secrets at `secrets/secrets.local.list` in repository root.

The verified entrypoint uses Aspire CLI 13.5.4. Install it with [official Aspire CLI setup](https://learn.microsoft.com/dotnet/aspire/cli/overview).

From repository root, run:

```powershell
$env:DEFENDER_LOCAL_SECRETS_FILE = (Resolve-Path .\secrets\secrets.local.list).Path
Push-Location .\src\Defender.AppHost
try {
    aspire run --apphost .\Defender.AppHost.csproj
}
finally {
    Pop-Location
}
```

The adjacent `aspire.config.json` points the CLI to `Defender.AppHost.csproj`. The `apphost.run.json` selects `Development`, which enables persistent AppHost .NET User Secrets. In managed worktrees, set `DEFENDER_LOCAL_SECRETS_FILE` to the absolute path of the local checkout's `secrets/secrets.local.list`, because ignored local secret files are absent there.

## Start

From repository root, use the Aspire CLI command above. The `Development` CLI profile enables persistent AppHost .NET User Secrets.

First launch restores/builds projects and pulls Docker images. AppHost uses persistent volumes `defender-aspire-mongo-data-v3`, `defender-aspire-mongo-keyfile-v3`, and `defender-aspire-postgres-data-v3`, creating them when absent. MongoDB and PostgreSQL start empty when these volumes are new. Key initializer creates replica-set key in its separate volume before Mongo starts. Wait for healthy resources, then open Dashboard URL printed in console.

Managed worktrees omit ignored local secret files. Set `DEFENDER_LOCAL_SECRETS_FILE` to absolute path of local checkout secret file before launch:

```powershell
$env:DEFENDER_LOCAL_SECRETS_FILE = 'E:\MyApps\Defender.MonoRepo\secrets\secrets.local.list'
```

Then start the stack with the Aspire CLI command above.

Direct execution of the built DLL skips launch profiles; set `DOTNET_ENVIRONMENT`, `ASPNETCORE_ENVIRONMENT`, and `ASPIRE_ENVIRONMENT` to `Development` first. The AppHost stops with a clear error before defining database resources if its environment is not `Development`.

AppHost uses `secrets/secrets.local.list` under repository root by default when file exists. Never commit file or paste values into console output.

Aspire generates `mongo-password` and `postgres-password` once for these fresh databases, then stores them in AppHost's .NET User Secrets so they stay stable across runs. AppHost has a stable `UserSecretsId` for this store. .NET User Secrets is plaintext development storage in the current user's profile, not an encrypted vault. Protect the account and never commit its files.

Existing `defender-aspire-mongo-data`, `defender-aspire-mongo-keyfile`, and `defender-aspire-postgres-data` volumes, plus the earlier `-v2` volumes, remain untouched for later recovery. Their database credentials may differ from the new User Secrets passwords. Aspire does not restore or copy application data from those volumes. Never delete old volumes to fix authentication. Use a data-preserving credential recovery before intentionally reusing them.

`Defender_App_SecretsEncryptionKey` remains required for Mongo secret decryption. AppHost uses supplied `Defender_App_JwtSecret` when present. Otherwise, it generates one shared ephemeral JWT key per AppHost run and injects it into JWT services. New run gets new key. AppHost injects optional secrets only into owning services.

AppHost sets Portal OAuth issuer to `http://localhost:47053` and MCP resource URI to `http://127.0.0.1:47056/mcp`. Portal accepts these loopback HTTP values only in `Development`, `Dev`, `Debug`, or `Local` environments. MCP issuer must match Portal discovery metadata. Production keeps HTTPS validation.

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

Use `powershell -NoProfile -File scripts/verify-aspire.ps1` to check 13 API readiness endpoints, Portal React root shell, and MCP readiness on loopback. It does not review visual layout, interactive sign-in, or downstream user flows.

Open `http://localhost:47054` for visual Portal UI review.

## Verified run

Current `main` code tests passed: AppHost 24/24; full Portal suite 333/333; focused Portal test project 150/150. Current `main` Aspire runtime was not rerun.

Separate `codex/aspire-main-integration` branch ran Aspire CLI 13.5.4 twice against existing `-v3` MongoDB data, MongoDB keyfile, and PostgreSQL volumes. Each run passed all 15 verifier checks. Portal discovery returned HTTP 200; issuer matched MCP metadata. Database credential fingerprints stayed stable across runs; no secret values recorded.

Branch runs cover startup, readiness, Portal UI shell, discovery metadata, and credential persistence. They do not cover visual UI review, interactive real-user OAuth login, token issuance, or production.

## Stop and restart

Press `Ctrl+C` once; wait for AppHost exit. Rerun the same Aspire CLI command. Aspire stops managed processes and containers. MongoDB, PostgreSQL, and keyfile volumes persist across runs. Initializer reuses existing key, enforces owner `999:999` and mode `0400`, then checks key length. Keep `defender-aspire-mongo-keyfile-v3` with `defender-aspire-mongo-data-v3`; replica-set authentication needs same durable key.

To stop Aspire and remove only exited containers labeled for this exact AppHost checkout, run from repository root:

```powershell
powershell -NoProfile -File scripts/stop-aspire.ps1
```

The script calls `aspire stop --apphost` first and aborts cleanup if it fails. It removes containers only when both owner and canonical AppHost project path hash labels match. It never removes volumes. Containers from runs before these labels existed are left alone and may need manual review.

Stop Compose local profile before launch. Compose and Aspire publish overlapping app ports; MongoDB uses host port `27017`. Stop Compose stack with:

```powershell
docker compose -f src/docker-compose.yml --profile local down
```
