# Aspire local orchestration roadmap

## Current source baseline

Current `main` source at `cc843be` declares 13 .NET resources: Portal API, 12 backend APIs, Portal React client, and Portal MCP.

- Infrastructure: MongoDB 7, one-member `rs0`, and `mongo-init`; Mongo data and keyfile use separate `-v3` volumes. PostgreSQL 16 uses `cache_database` and persistent `-v3` volume; Kafka includes Kafka UI.
- Key initializer runs before Mongo; key owner is `999:999`, mode `0400`.
- All 13 .NET resources wait for Mongo init. PostgreSQL and Kafka consumers wait for required resources too.
- AppHost injects existing service URL and infrastructure configuration keys. No Aspire service discovery for application-to-application calls.
- Ports: APIs pinned to `47050-47053` and `47057-47065`; Portal client to `47054`; MCP to `47056`; `47055` unused. Mongo host port pinned to `27017`. PostgreSQL and Kafka host ports not explicitly pinned.
- Secrets load from `secrets/secrets.local.list` or absolute `DEFENDER_LOCAL_SECRETS_FILE` path. `Defender_App_SecretsEncryptionKey` required. AppHost uses supplied JWT secret or one shared ephemeral key per run; optional secrets go only to owning resources.
- Stable AppHost `UserSecretsId` stores generated DB credentials in Development. .NET User Secrets is plaintext local storage.
- Portal OAuth uses loopback HTTP issuer `http://localhost:47053` and MCP resource URI `http://127.0.0.1:47056/mcp` only in local environments. Production retains HTTPS validation.
- `scripts/verify-aspire.ps1` checks 13 API readiness paths, Portal React root shell, and MCP readiness on loopback.
- No `Defender.ServiceDefaults` project or CI AppHost build guard yet.

Stop Compose local profile before Aspire launch because app and infrastructure ports overlap.

## Closeout evidence

| Gate | Result |
| --- | --- |
| AppHost tests on current `main` | Passed, 24/24; code tests only |
| Full Portal test suite on current `main` | Passed, 333/333 |
| Focused Portal test project on current `main` | Passed, 150/150 |
| Aspire CLI 13.5.4 runtime on `codex/aspire-main-integration` | Passed twice, 15/15 each |
| API readiness, Portal UI shell, MCP readiness | Passed on separate branch; loopback only |
| Portal discovery | HTTP 200; issuer matched MCP metadata on separate branch |
| Database credential persistence | Fingerprints stable across two runs; values not recorded |
| Current `main` Aspire startup | Unverified; no runtime rerun on current `main` |
| Visual UI review and user flows | Unverified; verifier checks UI root only |
| Real-user OAuth, token issuance, production, Helm/ArgoCD | Unverified |
| Direct Mongo replica, Kafka, and PostgreSQL checks | Unverified |
| Application data persistence across restart | Unverified |
| Windows and non-Windows platform matrix | Unverified |
| F5 launch | Unverified |

Separate-branch runtime runs preceded `cc843be`; that commit did not change AppHost runtime code. Current `main` test results prove code checks only. Branch results do not prove current `main` startup, interactive OAuth, production behavior, or application data persistence.

## Remaining gates

1. **Validate current `main` at runtime.** Set absolute `DEFENDER_LOCAL_SECRETS_FILE`; from `src/Defender.AppHost`, run `aspire run --apphost .\Defender.AppHost.csproj` with CLI 13.5.4 and `Development` profile. Inspect Dashboard; verify API, UI, and MCP readiness.
2. **Review Portal behavior.** Inspect UI visually, exercise real-user sign-in and a downstream call, and verify OAuth discovery/token flow. Verifier checks React shell only.
3. **Check infrastructure and persistence.** Inspect Mongo primary/member, Kafka, and PostgreSQL directly. Restart AppHost and verify application data persists. Keep keyfile with Mongo data volume.
4. **Check supported platforms.** Test Windows with Docker Desktop and each supported non-Windows Docker platform.
5. **Add CI guard.** Add AppHost build and configuration-test jobs to `.github/workflows/docker-build-publish.yml`.
6. **Optional: ServiceDefaults and telemetry.** After runtime passes, assess OpenTelemetry traces/metrics, health, and resilience defaults. Reconcile with existing Serilog and Prometheus settings.
7. **Optional: Aspire service discovery.** AppHost injects existing `*Options__Url` values. If needed, migrate clients one at a time to Aspire references and `Microsoft.Extensions.ServiceDiscovery`.
