# Aspire local orchestration roadmap

## Current source baseline

`src/Defender.AppHost/` declares 13 .NET resources: Portal API, 12 backend APIs, Portal React client, and Portal MCP. Source reviewed; runtime unverified.

- Infrastructure: MongoDB 7, persistent volume, and `mongo-init` for one-member `rs0` at `localhost:27017`; PostgreSQL 16 with `cache_database` and persistent volume; Kafka with Kafka UI.
- All 13 .NET resources wait for Mongo init. PostgreSQL and Kafka consumers wait for required resources too.
- AppHost injects existing service URL and infrastructure configuration keys. No Aspire service discovery for application-to-application calls.
- Ports: APIs pinned to `47050-47053` and `47057-47065`; Portal client to `47054`; MCP to `47056`; `47055` unused. Mongo host port pinned to `27017`. PostgreSQL and Kafka host ports not explicitly pinned.
- Secrets load from `secrets/secrets.local.list` or absolute `DEFENDER_LOCAL_SECRETS_FILE` path. `Defender_App_SecretsEncryptionKey` required. AppHost uses configured `Defender_App_JwtSecret` or generates ephemeral key per run. Optional secrets go only to owning resources.
- `src/Defender.AppHost.Tests/` has configuration tests. `scripts/verify-aspire.ps1` probes 13 API readiness paths, Portal UI, and MCP on loopback.
- No `Defender.ServiceDefaults` project or CI AppHost build guard yet.

Stop Compose local profile before Aspire launch because app and infrastructure ports overlap.

## Closeout evidence

| Gate | Result |
| --- | --- |
| Locked restore: `src/Defender.Core.sln` and `src/Defender.AppHost.Tests/` | Passed |
| AppHost build | Passed, 0 errors |
| AppHost configuration tests | Passed, 9/9 |
| MCP build | Passed |
| MCP tests | Passed, 33/33 |
| Core solution build | Passed, 0 errors |
| Core solution tests | Passed, 898/898 |
| Portal verification | Passed, 119.3 seconds |
| Aspire startup and Dashboard | Unverified |
| Mongo, Kafka, PostgreSQL runtime checks | Unverified |
| Portal authentication and downstream calls through Aspire | Unverified |
| MCP runtime and metadata | Unverified |
| Full stack restart and data-volume persistence | Unverified |
| `aspire run` or F5 launch | Unverified |

Build, test, and Portal results prove those checks only. They do not prove Aspire startup. Record command, platform, and result for runtime checks. Mark `aspire run` and F5 unverified until directly run.

## Remaining gates

1. **Validate supported platforms at runtime.** Run `dotnet run --project src/Defender.AppHost/Defender.AppHost.csproj`; inspect Dashboard states; verify Mongo primary/member address, Kafka, PostgreSQL, API readiness, Portal UI, and MCP. Exercise Portal sign-in and a downstream call. Restart AppHost; confirm named volumes persist. Check Windows with Docker Desktop and every supported non-Windows Docker platform.
2. **Add CI build guard.** `.github/workflows/docker-build-publish.yml` uses explicit service matrices; no AppHost build exists. Add AppHost build and configuration-test jobs.
3. **Optional: ServiceDefaults and telemetry.** After runtime passes, assess OpenTelemetry traces/metrics, health endpoints, and resilience defaults. Reconcile with existing Serilog and Prometheus settings.
4. **Optional: Aspire service discovery.** AppHost injects existing `*Options__Url` values. If limiting, migrate clients one at a time to Aspire references and `Microsoft.Extensions.ServiceDiscovery`.
