# Defender.MonoRepo

Last updated: 2026-11-09

## AI Agent Maintenance Rules

- If you are an AI agent and you are reading this file, first check the `Last updated` date above.
- If more than 1 month has passed since that date, review all commits made after that date and update this README if the documented behavior, structure, commands, ports, workflows, or dependencies have changed.
- Keep this file compact and high-signal for future readers and agents.
- Maximum target size for this README is 2,000 lines.
- If the file grows beyond that size, compress and reorganize the content, remove repetition, and keep only the most important and most operationally useful information here.
- Move detailed or narrow topic material into dedicated docs under `docs/` or service/tool specific `README.md` files, and leave links here instead of duplicating long explanations.
- Every documentation or instruction file must stay at or below 2,000 lines. If it exceeds that limit, compress it to essential operational information or move narrow detail into linked files.

A microservices monorepo for the Defender ecosystem: portal, identity, user management, wallet, gaming, budgeting, notifications, and supporting platform services.

## Table of Contents

- [Technical Overview](#technical-overview)
  - [Architecture](#architecture)
  - [Technology Stack](#technology-stack)
  - [Project Structure](#project-structure)
  - [Development Setup](#development-setup)
  - [Aspire Local Stack](#aspire-local-stack)
  - [Quick Start](#quick-start)
  - [Local Runtime Reference](#local-runtime-reference)
  - [Testing and Quality](#testing-and-quality)
  - [Task Execution Workflow](#task-execution-workflow)
  - [Troubleshooting and Common Ops](#troubleshooting-and-common-ops)
  - [Deployment](#deployment)
  - [CI/CD Pipeline](#cicd-pipeline)
- [Services Overview](#services-overview)
  - [Production Services](#production-services)
  - [Supporting Services](#supporting-services)
  - [Shared Libraries](#shared-libraries)
- [Business Context](#business-context)
  - [Service Business Meanings](#service-business-meanings)
  - [Integration Flow](#integration-flow)
  - [Use Cases](#use-cases)

---

## Technical Overview

### Architecture

The platform follows a microservices architecture with these principles:

- Clean Architecture / DDD layering in each service.
- CQRS pattern (MediatR) for command/query separation.
- REST APIs with OpenAPI/Swagger.
- Event-driven communication through Kafka.
- BFF pattern in `Defender.Portal`.
- HTTP-based service-to-service calls.
- Eventual consistency where asynchronous processing is required.

#### Architecture Layers

Each service typically follows:

```
WebApi / WebUI   -> API layer (controllers, middleware)
Application      -> Business logic (handlers, services, DTOs)
Domain           -> Domain models and contracts
Infrastructure   -> Repositories, clients, external adapters
```

### Technology Stack

#### Backend Technologies

- .NET 10.0 (`TargetFramework` is centralized in `src/Directory.Build.props`)
- ASP.NET Core
- MediatR 14.2.0
- AutoMapper 16.2.0
- FluentValidation 12.1.1
- MongoDB.Driver 3.10.0
- Npgsql 10.0.3 (PostgreSQL access)
- Confluent.Kafka 2.15.0
- JWT Bearer Authentication
- Serilog 4.4.0
- Swashbuckle.AspNetCore 10.2.3

#### Frontend Technologies

- React 19.2.7
- TypeScript 6.0.3
- Material UI 9.2.0
- Redux Toolkit 2.12.0
- React Router 8.3.0
- i18next

#### Infrastructure and DevOps

- Docker
- Kubernetes
- Helm
- ArgoCD
- Forgejo Actions

#### Third-Party Integrations

- Brevo / SendinBlue (email delivery)
- Google OAuth
- Exchange-rate integration used by budgeting workflows

### Project Structure

```
Defender.MonoRepo/
|-- .github/workflows/             # Forgejo Actions workflows
|-- docs/                          # Project docs
|-- helm/                          # ArgoCD manifests + Helm chart template
|-- scripts/                       # Automation scripts
|-- secrets/                       # Local/dev secret file templates
|-- src/                           # Services, shared libs, docker files
|   |-- Defender.Portal/
|   |-- Defender.Portal.Mcp/       # Remote MCP server; calls only the Portal BFF
|   |-- Defender.IdentityService/
|   |-- Defender.UserManagementService/
|   |-- Defender.WalletService/
|   |-- Defender.RiskGamesService/
|   |-- Defender.NotificationService/
|   |-- Defender.JobSchedulerService/
|   |-- Defender.BudgetTracker/
|   |-- Defender.PersonalFoodAdvisor/
|   |-- Defender.GeneralTestingService/
|   |-- Defender.CarService/       # My Garage vehicle, maintenance, history, insurance API
|   |-- Defender.ExchangeService/  # Short-lived text/file transfers by code
|   |-- Defender.Common/
|   |-- Defender.Kafka/
|   |-- Defender.DistributedCache/
|   |-- Dockerfile.Service
|   |-- Dockerfile.Portal
|   `-- docker-compose.yml
|-- tools/
`-- Defender.Core.sln
```

#### Service Structure

Typical service layout:

```
Defender.ServiceName/
`-- src/
    |-- Application/
    |-- Domain/
    |-- Infrastructure/
    |-- WebApi/ or WebUI/
    `-- Tests/
```

### Development Setup

#### Prerequisites

- .NET 10 SDK
- Docker Desktop
- Node.js 16+ (Portal frontend)

#### Local Development

1. Clone repository
   ```bash
   git clone <repository-url>
   cd Defender.MonoRepo
   ```

2. Restore and build
   ```bash
   dotnet restore Defender.Core.sln
   dotnet build Defender.Core.sln -c Debug
   ```

3. Start local stack (Docker)
   ```bash
   docker compose -f src/docker-compose.yml --profile local up -d --build
   ```

4. Run services locally (optional, outside compose)
   - Run each service from its `WebApi`/`WebUI` project via `dotnet run`
   - Portal client app:
     ```bash
     cd src/Defender.Portal/src/WebUI/ClientApp
     npm install
     npm start
     ```

5. Default local compose endpoints
   - Portal: `http://localhost:47053`
   - Identity API: `http://localhost:47050`
   - User Management API: `http://localhost:47051`
   - Notification API: `http://localhost:47052`
   - Swagger: `{service-base-url}/swagger`

#### Environment Configuration

Services use `appsettings.json` plus environment overrides, usually:

- `appsettings.Local.json`
- `appsettings.Dev.json`
- `appsettings.Debug.json`
- `appsettings.Prod.json`

### Aspire Local Stack

Run full Portal stack locally with Aspire. Requirements: .NET 10 SDK, Aspire CLI 13.5.4, Docker Desktop with Linux engine running, Node.js, npm, and local secrets file at `secrets/secrets.local.list`.

From repository root, set the local secrets path, then run the AppHost from its directory:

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

The adjacent `src/Defender.AppHost/apphost.run.json` selects `Development`, which stores generated database credentials in AppHost .NET User Secrets. In managed worktrees, point `DEFENDER_LOCAL_SECRETS_FILE` to the absolute path of the local checkout's `secrets/secrets.local.list`; ignored secrets are absent from worktrees. Direct DLL execution requires `DOTNET_ENVIRONMENT=Development`, `ASPNETCORE_ENVIRONMENT=Development`, and `ASPIRE_ENVIRONMENT=Development`. See [AppHost README](src/Defender.AppHost/README.md) for volume names and validation details.

First launch restores and builds projects, pulls Docker images, and creates persistent local data volumes. Open Aspire Dashboard URL printed in console. App endpoints use ports `47050-47054` and `47056-47065`; port `47055` stays unused. Full service map and local operations live in [AppHost README](src/Defender.AppHost/README.md).

Managed worktrees omit ignored secret files. Set `DEFENDER_LOCAL_SECRETS_FILE` to absolute path of local checkout's `secrets/secrets.local.list` before launch. Default uses repository-root secret file when present.

Press `Ctrl+C` to stop stack; rerun launch command to restart. Aspire stops managed processes and containers; named database volumes persist. Stop Compose local profile first because Compose and Aspire use overlapping host ports: `docker compose -f src/docker-compose.yml --profile local down`.

Check local stack with `powershell -NoProfile -File scripts/verify-aspire.ps1`; verifier probes loopback only.

CLI 13.5.4 runtime evidence comes from separate `codex/aspire-main-integration` branch: two runs, 15/15 checks each, against MongoDB data/keyfile and PostgreSQL `-v3` volumes. Checks covered 13 API readiness endpoints, Portal UI shell, MCP readiness, Portal discovery HTTP 200 with matching issuer metadata, and stable database credential fingerprints.

Current `main` code tests passed: AppHost 24/24; full Portal suite 333/333; focused Portal test project 150/150. Aspire runtime was not rerun on current `main`. Branch runs did not cover visual UI review, interactive real-user OAuth, token issuance, or production.

Aspire setup is local development only; it never publishes or deploys services. See [Aspire roadmap](docs/aspire-local-orchestration-plan.md) for evidence boundaries and open gates.

### Quick Start

Minimal end-to-end bootstrap for a new local environment:

1. Ensure Docker network exists (compose expects `external-network`):
   ```bash
   docker network create external-network
   ```
   Ignore the error if the network already exists.

2. Restore + build once:
   ```bash
   dotnet restore Defender.Core.sln
   dotnet build Defender.Core.sln -c Debug
   ```

3. Start local infra + services:
   ```bash
   docker compose -f src/docker-compose.yml --profile local up -d --build
   ```

4. Verify containers are up:
   ```bash
   docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
   ```

5. Open Portal and Swagger:
   - Portal: `http://localhost:47053`
   - Swagger for any API service: `http://localhost:<port>/swagger`

### Local Runtime Reference

#### Application Services (`--profile local`)

| Service | Container | Local URL | Swagger |
|---|---|---|---|
| Defender.IdentityService | `LocalIdentityService` | `http://localhost:47050` | `http://localhost:47050/swagger` |
| Defender.UserManagementService | `LocalUserManagementService` | `http://localhost:47051` | `http://localhost:47051/swagger` |
| Defender.NotificationService | `LocalNotificationService` | `http://localhost:47052` | `http://localhost:47052/swagger` |
| Defender.Portal | `LocalPortal` | `http://localhost:47053` | N/A |
| Defender.JobSchedulerService | `LocalJobSchedulerService` | `http://localhost:47057` | `http://localhost:47057/swagger` |
| Defender.WalletService | `LocalWalletService` | `http://localhost:47058` | `http://localhost:47058/swagger` |
| Defender.GeneralTestingService | `LocalGeneralTestingService` | `http://localhost:47059` | `http://localhost:47059/swagger` |
| Defender.RiskGamesService | `LocalRiskGamesService` | `http://localhost:47060` | `http://localhost:47060/swagger` |
| Defender.BudgetTracker | `LocalBudgetTrackerService` | `http://localhost:47061` | `http://localhost:47061/swagger` |
| Defender.PersonalFoodAdvisor | `LocalPersonalFoodAdvisorService` | `http://localhost:47062` | `http://localhost:47062/swagger` |
| Defender.HealthCareService | `LocalHealthCareService` | `http://localhost:47063` | `http://localhost:47063/swagger` |
| Defender.TravelCalendarService | `LocalTravelCalendarService` | `http://localhost:47064` | `http://localhost:47064/swagger` |
| Defender.CarService | `LocalCarService` | `http://localhost:47065` | `http://localhost:47065/swagger` |

#### Local Infrastructure Services

| Component | Container | Access |
|---|---|---|
| MongoDB (replica set `rs0`) | `mongo_local` | `localhost:27017` |
| PostgreSQL | `local-postgres-service` | `localhost:5432` |
| ZooKeeper | `local-zookeeper` | `localhost:2181` |
| Kafka broker | `local-kafka-service` | `localhost:9092` |
| Kafka UI | `local-kafka-ui` | `http://localhost:8080` |
| pgAdmin | `local-pgadmin` | `http://localhost:5050` (`admin@example.com` / `admin`) |

#### My Garage checks

```powershell
dotnet test src/Defender.CarService/Defender.CarService.sln -c Debug
powershell -NoProfile -File scripts/verify-portal.ps1
docker compose -f src/docker-compose.yml config --quiet
docker compose -f src/docker-compose.yml --profile local config --quiet
docker compose -f src/docker-compose.yml --profile dev config --quiet
helm lint helm/service-template
helm template car-service helm/service-template -f helm/service-template/values-car.yaml
helm template portal helm/service-template -f helm/service-template/values-portal.yaml
```

Run Compose config checks separately. Local and dev profiles publish overlapping host ports;
enabling both profiles together can cause port collisions.

CarService owns user-scoped vehicle, maintenance, history, and insurance data. Local Compose uses
`47065`; Dev Compose uses `49065`. Mongo runs with existing replica set `rs0` for transactions.

### Testing and Quality

#### Run Tests

Run the full monorepo solution tests:

```bash
dotnet test Defender.Core.sln
```

Run tests for a specific service:

```bash
dotnet test src/Defender.WalletService/Defender.WalletService.sln
```

Run a single test project directly:

```bash
dotnet test src/Defender.WalletService/src/Tests/Defender.WalletService.Tests.csproj
```

#### Coverage Dashboard

The repository includes a coverage dashboard generator:

```bash
pwsh scripts/coverage-dashboard.ps1
```

Open the generated report directly:

```bash
pwsh scripts/coverage-dashboard.ps1 -OpenReport
```

If coverage tools are missing, install:

```bash
dotnet tool install --global dotnet-coverage
dotnet tool install --global dotnet-reportgenerator-globaltool
```

Coverage artifacts are written to `artifacts/coverage/dashboard`.

#### Test Layout Convention

Within each `Defender.<Service>` use `src/Tests/` and group tests by layer:

- `Services/`
- `Handlers/`
- `Validators/`
- `Models/`
- `Domain/`
- `Infrastructure/Clients/`
- `Infrastructure/Mappings/`
- `Controllers/`

Use test naming style: `Method_WhenCondition_ExpectedResult`.

### Task Execution Workflow

For every task that changes behavior, follow this delivery flow:

1. Turn approved requirements into a Superpowers specification, implementation plan, then implementation.
2. Run focused unit tests and all relevant local checks.
3. Start `docker compose -f src/docker-compose.yml --profile local up -d --build`, run affected applications, and test changed behavior locally in detail.
4. Commit scoped changes. Pushes that publish images, Forgejo Actions build/publish dispatches, and image promotion are separate production actions.
5. Before any production action, ask for and receive explicit user approval in the current task. Approval to implement, commit, or use `main` does not approve publication or deployment.
6. Only after approval, push/publish/promote the selected version, verify ArgoCD desired and live state, then smoke-test affected public endpoints and user journeys.

Steps 1-3 are default for runtime changes. Step 4 may be performed when the user requests a commit. Steps 4-6 that publish or deploy, plus all production smoke tests, require explicit user approval; documentation-only changes stop after local documentation verification and commit.

### Troubleshooting and Common Ops

#### Common Local Issues

1. `network external-network declared as external, but could not be found`
   - Fix: `docker network create external-network`

2. Port collision on `4705x`, `4706x`, `5432`, `9092`, or `27017`
   - Fix: stop local processes or adjust host port mappings in `src/docker-compose.yml`

3. Service container is running but API is not reachable
   - Check logs: `docker logs <container-name> --tail 200`
   - Confirm environment file exists: `secrets/secrets.local.list`

4. Need clean rebuild of local stack
   - Recreate containers: `docker compose -f src/docker-compose.yml --profile local down`
   - Start again: `docker compose -f src/docker-compose.yml --profile local up -d --build`

#### Helpful Maintenance Commands

```bash
# Stop stack
docker compose -f src/docker-compose.yml --profile local down

# Start dev profile instead of local
docker compose -f src/docker-compose.yml --profile dev up -d --build

# Show only Defender containers
docker ps --filter "name=Local" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```

### Deployment

#### Containerization

- `src/Dockerfile.Service` for API services
- `src/Dockerfile.Portal` for Portal
- `src/Defender.ExchangeService/Dockerfile` for the .NET 10 Exchange API.
- Exchange offline Compose and Traefik templates live in `src/Defender.ExchangeService/deploy/README.md`. They stage HomeServer topology files in this repo and do not edit HomeServer.

#### Kubernetes Deployment

- Helm chart template: `helm/service-template/`
- Service values files: `helm/service-template/values-*.yaml`
- ArgoCD app definitions: `helm/argocd-applications/`
- CarService values: `helm/service-template/values-car.yaml`; ArgoCD app: `car-service` in `defender`.
- Portal uses a no-surge rolling strategy (`maxSurge: 0`, `maxUnavailable: 1`)
  because the single-node home-server cluster has no spare CPU for a second
  Portal Pod during an update, and requests `20m` CPU while keeping its
  `250m` CPU limit.
- Travel Calendar uses the same no-surge strategy and `5m` CPU request so
  its image updates remain schedulable on that node.
- CarService uses `defendersd/defender.car` and `/health` plus `/health/ready` probes.

#### ArgoCD Integration

- Argo project and RBAC configuration: `helm/argocd-config/`
- Image-tag promotion workflow: `.github/workflows/promote-image-tag.yml` (manual dispatch)

See [OPERATIONS-GUIDE.md](./docs/OPERATIONS-GUIDE.md) for details.

#### Deployment Environments

- Development workloads: `defender` namespace
- Staging workloads: `defender-staging` namespace
- ArgoCD control plane: `argocd` namespace

### CI/CD Pipeline

#### Forgejo Actions Workflows

Workflows run on Forgejo (`https://git.home.coded-by-danil.dev`) on the self-hosted runner in LXC 107 `ci-runner` on the home server. Repository secrets are set in Forgejo repo Settings > Actions > Secrets. Logs are available only in the Forgejo web UI.

1. Build and publish (`.github/workflows/docker-build-publish.yml`)
   - Triggers on push to `main`/`develop`, tags, PRs, and manual dispatch
   - Runs test jobs and docker build jobs in parallel
   - Builds per matrix service set (or single selected service)
   - Publishes images to Docker Hub (not on PRs)
   - Includes NuGet egress preflight before test execution

2. Promote image tag (`.github/workflows/promote-image-tag.yml`)
   - Manual dispatch only
   - Updates Helm values image tags
   - Commits and pushes changes when required
   - ArgoCD can take up to 3 minutes after the promotion commit to detect and deploy the new version

#### Build Process

1. Source-change check gates whether matrix jobs run.
2. Tests and image builds execute in parallel jobs.
3. Image tags include branch/SHA/date-based variants.
4. Promotion to ArgoCD values is handled by a separate workflow.

Image publication, image promotion, ArgoCD mutation, and deployment require explicit approval in
the current task.

### CarService manual-sync exception

CarService always uses manual ArgoCD sync. Mutable `latest` bootstrap and immutable promoted tags remain manual.
Required flow:
publish an immutable CarService tag, then promotion commits values-car.yaml. After current-task
deployment approval, run manual ArgoCD sync for `car-service`. Promotion does not auto-deploy
CarService.

---

## Services Overview

### Production Services

1. Defender.Portal - Main UI and BFF
2. Defender.Portal.Mcp - Remote Streamable HTTP MCP service for Portal OAuth and Travel Calendar, BudgetTracker, and My Garage access
3. Defender.IdentityService - Authentication and authorization
4. Defender.UserManagementService - User profile management
5. Defender.WalletService - Wallets and transactions
6. Defender.RiskGamesService - Lottery and gaming
7. Defender.NotificationService - Outbound notifications
8. Defender.BudgetTracker - Balance tracking, regular expenses, and monthly reviews
9. Defender.PersonalFoodAdvisor - Menu parsing and food recommendations
10. Defender.HealthCareService - Personal health timeline
11. Defender.TravelCalendarService - Travel calendar and trip planning
12. Defender.CarService - User-owned My Garage vehicles and service records
13. Defender.ExchangeService - Short-lived text and file transfers by code

### Supporting Services

1. Defender.JobSchedulerService - Scheduled/recurring background jobs
2. Defender.GeneralTestingService - Platform testing utilities

### Shared Libraries

1. Defender.Common - Shared helpers, errors, base abstractions
2. Defender.Kafka - Kafka integration abstractions
3. Defender.DistributedCache - Distributed cache support

Shared-library operational guarantees:

- Distributed cache defaults to a 30-hour TTL; expired entries are excluded by the existing read query, without adding cleanup workers.
- Secret encryption writes versioned AES-GCM payloads and can still decrypt legacy ciphertexts.
- Kafka request/response uses a short-lived consumer per active request, waits for its assignment before publishing, and creates no idle background consumer.

---

## Business Context

### Service Business Meanings

#### Defender.Portal

- Business purpose: the primary user-facing channel and BFF that composes multiple backend services into one coherent product experience.
- Primary responsibilities: authenticate users, orchestrate cross-service workflows, and expose account, wallet, gaming, budget, and food-advisor views in a single UI.
- Key integrations: `Defender.IdentityService`, `Defender.UserManagementService`, `Defender.WalletService`, `Defender.RiskGamesService`, `Defender.BudgetTracker`, `Defender.PersonalFoodAdvisor`, and `Defender.NotificationService`.
- Business value: reduces frontend complexity, centralizes user journeys, and shortens time-to-deliver new cross-domain features.

#### Defender.IdentityService

- Business purpose: platform security boundary for authentication, authorization, and access-token lifecycle management.
- Primary responsibilities: credential and OAuth login flows, JWT issuance/validation, access-code flows (verification/reset), and role-based access enforcement.
- Key integrations: Google OAuth provider, `Defender.NotificationService` for verification/recovery messaging, and downstream APIs that validate issued tokens.
- Business value: enforces consistent security policy across all services and minimizes duplicated auth logic in product domains.

#### Defender.UserManagementService

- Business purpose: source of truth for user profile data and account-level metadata outside of credentials.
- Primary responsibilities: create/update profile records, expose user details for internal consumers, and manage profile lifecycle state used by dependent domains.
- Key integrations: `Defender.Portal` (profile UX), `Defender.IdentityService` (identity linkage), and business services that require normalized user information.
- Business value: keeps user data consistent across domains and prevents fragmentation of customer information.

#### Defender.WalletService

- Business purpose: transactional finance core that manages wallets, balances, and money movement.
- Primary responsibilities: wallet/account provisioning, deposits/withdrawals/transfers, transaction history, and reliable processing in synchronous and asynchronous flows.
- Key integrations: `Defender.RiskGamesService` for game payments/payouts, Kafka events for downstream processing, and `Defender.NotificationService` for transaction messaging.
- Business value: provides financial integrity and auditable transaction behavior required for trust and regulatory readiness.

#### Defender.RiskGamesService

- Business purpose: gaming domain engine for lotteries/draws and ticket purchase lifecycle.
- Primary responsibilities: manage draw configuration and availability, validate and register ticket purchases, and handle outcome settlement logic.
- Key integrations: `Defender.WalletService` for payment and winnings, `Defender.NotificationService` for user confirmations, and `Defender.Portal` for game interaction.
- Business value: drives user engagement and monetization through controlled, auditable game operations.

#### Defender.NotificationService

- Business purpose: outbound communication hub for transactional and account-related notifications.
- Primary responsibilities: render/send notifications through provider integrations, track delivery status, and support retry/failure handling workflows.
- Key integrations: Brevo/SendinBlue provider, plus upstream triggers from identity, wallet, gaming, and onboarding workflows.
- Business value: ensures users receive critical messages at the right time, improving trust, activation, and supportability.

#### Defender.BudgetTracker

- Business purpose: personal-finance planning domain for organizing balances, recurring expenses, and financial comfort over time.
- Primary responsibilities: manage budget positions/groups, capture independent balance and regular-expense monthly snapshots, and support financial overview/reporting features.
- Key integrations: `Defender.Portal` for user interaction and wallet-linked data flows where budget context depends on transactional state.
- Business value: helps users build better financial habits and increases long-term product stickiness.

#### Defender.PersonalFoodAdvisor

- Business purpose: food-advisory domain that turns menu data into personalized dining recommendations.
- Primary responsibilities: ingest/parse menu content, manage user preference context, and produce recommendation/session outcomes for UI consumption.
- Key integrations: `Defender.Portal` for user journeys, background/event workflows for parsing, and shared platform services for persistence and messaging.
- Business value: expands platform utility beyond finance and gaming, increasing daily-use potential and user retention.

#### Defender.JobSchedulerService

- Business purpose: scheduler/orchestration backbone for recurring and delayed background execution.
- Primary responsibilities: register and manage schedules, trigger jobs at runtime, and emit execution signals/events to target services.
- Key integrations: Kafka/event-driven infrastructure and internal consumers that need periodic processing without tight coupling.
- Business value: centralizes automation concerns, reduces duplicate cron-like implementations, and improves operational reliability.

#### Defender.GeneralTestingService

- Business purpose: non-customer-facing utility service used for platform verification and integration testing scenarios.
- Primary responsibilities: expose controlled test endpoints/workflows, generate deterministic test interactions, and validate cross-service behavior in local/dev environments.
- Key integrations: local infrastructure stack (Kafka, MongoDB, PostgreSQL) and service APIs under test.
- Business value: improves release confidence and troubleshooting speed by giving teams a repeatable system-level validation surface.

### Integration Flow

#### User Registration and Onboarding

1. User registration -> `IdentityService`
2. Email verification -> `NotificationService`
3. Profile creation -> `UserManagementService`
4. Wallet provisioning -> `WalletService`
5. Onboarding UI -> `Portal`

#### Financial Transaction Flow

1. Transaction request -> `Portal`
2. Validation and execution -> `WalletService`
3. Event publishing -> Kafka
4. Notifications -> `NotificationService`
5. Updated state shown in `Portal`

#### Lottery Purchase Flow

1. Draw discovery -> `Portal` + `RiskGamesService`
2. Ticket selection and purchase -> `RiskGamesService`
3. Payment operation -> `WalletService`
4. Confirmation -> `NotificationService`
5. Updated tickets view -> `Portal`

### Use Cases

#### Personal Finance Management

User capabilities:

- Manage wallet balances and transactions
- Organize budget positions and reviews
- Track financial state through portal views

Services involved: Portal, WalletService, BudgetTracker, UserManagementService

#### Gaming and Entertainment

User capabilities:

- Browse draws and buy tickets
- Track purchase history and results
- Receive winnings and notifications

Services involved: Portal, RiskGamesService, WalletService, NotificationService

#### Account Security

User capabilities:

- Authenticate via credentials or Google OAuth
- Verify email and recover account access
- Manage account profile settings

Services involved: Portal, IdentityService, UserManagementService, NotificationService

#### Administrative Operations

Admin capabilities:

- Monitor users and transactions
- Operate gaming and scheduling workflows
- Review service-level operational behavior

Services involved: Portal (admin views), backend services

---

## Additional Resources

- Project and domain overview: [docs/PROJECT-OVERVIEW.md](./docs/PROJECT-OVERVIEW.md)
- Development guide: [docs/DEVELOPMENT-GUIDE.md](./docs/DEVELOPMENT-GUIDE.md)
- Deployment and observability: [docs/OPERATIONS-GUIDE.md](./docs/OPERATIONS-GUIDE.md)
- Workflow docs: [.github/workflows/README.md](./.github/workflows/README.md)
- Compact verification and deployment scripts: [scripts/README.md](./scripts/README.md)
- Service-specific docs: service-level `README.md` and `AGENTS.md` files
- API docs: `/swagger` endpoint on each API service
- Demo environment: https://portal.coded-by-danil.dev/

---
