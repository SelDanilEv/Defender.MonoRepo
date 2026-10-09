# Defender Platform -- Project Overview

*Last updated: March 5, 2026*

## Table of Contents

- [Introduction](#introduction)
- [High-Level Architecture](#high-level-architecture)
- [Technology Stack](#technology-stack)
- [Repository Structure](#repository-structure)
- [Services Catalog](#services-catalog)
- [Shared Libraries](#shared-libraries)
- [Portal Frontend](#portal-frontend)
- [Communication Patterns](#communication-patterns)
- [Data Storage](#data-storage)
- [Security](#security)
- [Infrastructure and Deployment](#infrastructure-and-deployment)
- [CI/CD Pipeline](#cicd-pipeline)
- [Developer Tooling](#developer-tooling)

---

## Introduction

Defender is a multi-service platform built as a .NET monorepo. It consists of 11 backend microservices, the Portal and Portal MCP services, a local-only GeneralTestingService, 3 shared libraries, and a full GitOps deployment pipeline. The platform provides identity management, wallet/banking, budgeting, risk-based games (lotteries), notifications, personal food advising via AI, scheduling, health timelines, travel planning, and My Garage vehicle records through a Backend-For-Frontend (BFF) portal.

---

## High-Level Architecture

The platform follows a microservices architecture with a BFF pattern. The Portal acts as the single entry point for end users, proxying requests to internal services. Services communicate synchronously via HTTP and asynchronously via Apache Kafka.

```mermaid
graph TB
    subgraph clientLayer [Client Layer]
        SPA["React SPA<br/>(Portal Frontend)"]
    end

    subgraph bff [BFF Layer]
        Portal["Defender.Portal<br/>(ASP.NET Core + React)"]
    end

    subgraph coreServices [Core Services]
        Identity["IdentityService"]
        UserMgmt["UserManagementService"]
        Wallet["WalletService"]
        Notification["NotificationService"]
    end

    subgraph domainServices [Domain Services]
        RiskGames["RiskGamesService"]
        BudgetTracker["BudgetTracker"]
        FoodAdvisor["PersonalFoodAdvisor"]
        TravelCalendar["TravelCalendarService"]
        CarService["CarService"]
    end

    subgraph infra [Infrastructure Services]
        JobScheduler["JobSchedulerService"]
        GeneralTesting["GeneralTestingService"]
    end

    subgraph dataLayer [Data Layer]
        MongoDB[("MongoDB 7.0<br/>Replica Set")]
        Postgres[("PostgreSQL 16<br/>Distributed Cache")]
        Kafka["Apache Kafka"]
    end

    subgraph external [External APIs]
        Google["Google OAuth"]
        SendinBlue["SendinBlue Email"]
        Gemini["Google Gemini AI"]
        HuggingFace["HuggingFace AI"]
        ExchangeRates["Exchange Rates API"]
    end

    SPA --> Portal
    Portal --> Identity
    Portal --> TravelCalendar
    TravelCalendar --> MongoDB
    Portal --> CarService
    CarService --> MongoDB
    Portal --> UserMgmt
    Portal --> Wallet
    Portal --> Notification
    Portal --> RiskGames
    Portal --> BudgetTracker
    Portal --> FoodAdvisor

    Identity --> MongoDB
    UserMgmt --> MongoDB
    Wallet --> MongoDB
    Wallet --> Kafka
    Wallet --> Postgres
    Notification --> MongoDB
    RiskGames --> MongoDB
    RiskGames --> Kafka
    BudgetTracker --> MongoDB
    FoodAdvisor --> MongoDB
    FoodAdvisor --> Kafka
    JobScheduler --> MongoDB
    JobScheduler --> Kafka
    Portal --> Postgres

    Identity --> Google
    Notification --> SendinBlue
    FoodAdvisor --> Gemini
    FoodAdvisor --> HuggingFace
    BudgetTracker --> ExchangeRates
```

### Service Architecture (Clean Architecture)

Every service follows a four-layer Clean Architecture pattern, enforced via the service-template:

```mermaid
graph LR
    subgraph service ["Each Microservice"]
        WebApi["WebApi<br/>(Controllers, DI, Middleware)"]
        App["Application<br/>(MediatR Handlers, Services, Validators)"]
        Domain["Domain<br/>(Entities, Enums, Constants)"]
        Infra["Infrastructure<br/>(Repositories, HTTP Clients, Wrappers)"]
    end

    WebApi --> App
    WebApi --> Infra
    App --> Domain
    Infra --> App
```

| Layer | Responsibility |
|-------|---------------|
| **Domain** | Entities implementing `IBaseModel`, enums, domain constants. No external dependencies beyond `Defender.Common`. |
| **Application** | MediatR command/query handlers, FluentValidation validators, application services, interface definitions for repositories and wrappers. |
| **Infrastructure** | MongoDB repositories extending `BaseMongoRepository<T>`, typed HTTP client wrappers, external API integrations. |
| **WebApi** | ASP.NET Core host, controllers extending `BaseApiController`, JWT authentication, Swagger, ProblemDetails middleware. |

---

## Technology Stack

| Category | Technology | Version |
|----------|-----------|---------|
| **Runtime** | .NET | 10.0 |
| **Language** | C# | Latest (nullable, implicit usings) |
| **Web Framework** | ASP.NET Core | 10.0 |
| **CQRS / Mediator** | MediatR | 14.0.0 |
| **Validation** | FluentValidation | 12.1.1 |
| **Object Mapping** | AutoMapper | 16.0.0 |
| **Database** | MongoDB | Driver 3.6.0, Server 7.0 |
| **Cache** | PostgreSQL (via Dapper) | Npgsql 10.0.1, Dapper 2.1.66 |
| **Messaging** | Apache Kafka | Confluent.Kafka 2.13.0 |
| **Authentication** | JWT Bearer | 10.0.2 |
| **Logging** | Serilog | 4.3.0 |
| **Error Handling** | Hellang.Middleware.ProblemDetails | 6.5.1 |
| **API Docs** | Swashbuckle (Swagger) | 10.1.0 |
| **Code Analysis** | Roslynator.Analyzers | 4.15.0 |
| **Testing** | xUnit + Moq + Coverlet | 2.9.3 / 4.20.72 / 6.0.4 |
| **Frontend** | React + TypeScript + MUI | 17.0.2 / 4.7.3 |
| **State Management** | Redux | (redux-thunk) |
| **Routing** | react-router-dom | v6 |
| **i18n** | i18next + react-i18next | |
| **Containers** | Docker (Alpine-based) | Multi-stage builds |
| **Orchestration** | Kubernetes + Helm | |
| **GitOps** | ArgoCD | |
| **CI/CD** | Forgejo Actions | |
| **Package Management** | MSBuild Central Package Management | `Directory.Packages.props` |

---

## Repository Structure

```
Defender.MonoRepo/
├── .github/workflows/           # CI/CD pipelines
├── docs/                        # Project documentation
├── helm/
│   ├── argocd-applications/     # ArgoCD Application manifests (per env)
│   ├── argocd-config/           # ArgoCD server configuration
│   └── service-template/        # Shared Helm chart + per-service values
├── scripts/                     # Automation scripts (bash, PowerShell)
├── secrets/                     # Secret templates (gitignored)
├── src/
│   ├── Defender.BudgetTracker/
│   ├── Defender.CarService/
│   ├── Defender.Common/         # Shared library
│   ├── Defender.DistributedCache/  # Shared library
│   ├── Defender.GeneralTestingService/
│   ├── Defender.IdentityService/
│   ├── Defender.JobSchedulerService/
│   ├── Defender.Kafka/          # Shared library
│   ├── Defender.NotificationService/
│   ├── Defender.PersonalFoodAdvisor/
│   ├── Defender.Portal/         # BFF + React SPA
│   ├── Defender.Portal.Mcp/     # Portal MCP service
│   ├── Defender.RiskGamesService/
│   ├── Defender.UserManagementService/
│   ├── Defender.WalletService/
│   ├── service-template/        # Scaffold for new services
│   ├── Directory.Build.props    # Shared MSBuild properties (net10.0)
│   ├── Directory.Packages.props # Centralized NuGet versions
│   ├── Dockerfile.Service       # Shared Dockerfile for WebApi services
│   ├── Dockerfile.Portal        # Dockerfile for Portal (includes Node.js)
│   ├── docker-compose.yml       # Local/dev infrastructure stack
│   └── Defender.Core.sln        # Umbrella solution
└── tools/
    ├── Defender.SecretManagementService/  # Secret CRUD via MongoDB
    └── Defender.SimpleMongoMigrator/      # Database migration tool
```

---

## Services Catalog

| Service | Port | Purpose | Key Dependencies |
|---------|------|---------|-----------------|
| **Defender.IdentityService** | 47050 | Authentication, JWT token issuance, Google OAuth, access codes, login history | Google APIs, UserManagement, Notification |
| **Defender.UserManagementService** | 47051 | User profile CRUD, role management, account blocking | Identity |
| **Defender.NotificationService** | 47052 | Email notifications (verification codes, general emails) via SendinBlue | SendinBlue API |
| **Defender.Portal** | 47053 | BFF gateway + React SPA. Proxies all user requests to internal services | All services, DistributedCache |
| **Defender.JobSchedulerService** | 47057 | Scheduled job execution via Kafka. Stores jobs in MongoDB, publishes events on schedule | Kafka |
| **Defender.WalletService** | 47058 | Multi-currency wallets, transactions, recharges, transfers | Kafka, DistributedCache |
| **Defender.GeneralTestingService** | 47059 | End-to-end regression testing (login, wallet, transfers). Not included in CI build | Portal, Identity |
| **Defender.RiskGamesService** | 47060 | Lottery games, draws, ticket purchasing, prize distribution | Kafka, Wallet |
| **Defender.BudgetTracker** | 47061 | Personal budget tracking, position management, exchange rates, diagrams | Exchange Rates API |
| **Defender.PersonalFoodAdvisor** | 47062 | AI-powered menu parsing, dish extraction, personalized food recommendations | Gemini AI, HuggingFace, Kafka |
| **Defender.HealthCareService** | 47063 | User health timeline and shareable charts | MongoDB |
| **Defender.TravelCalendarService** | 47064 | Travel planning, event calendar, budgets, POIs and packing list | MongoDB, Portal BFF |
| **Defender.CarService** | 47065 | User-scoped vehicles, maintenance, service history, and insurance | MongoDB, Portal BFF |

---

## Shared Libraries

### Defender.Common

The foundational shared library referenced by all services. Provides:

- **BaseMongoRepository\<T\>** -- Generic MongoDB repository with CRUD, filtering (`FindModelRequest<T>`), pagination (`PagedResult<T>`), and transaction support.
- **IBaseModel** -- Entity contract (`Guid Id` with BSON attributes).
- **MediatR Behaviors** -- `LoggingBehavior`, `UnhandledExceptionBehavior`, `ValidationBehavior` (pipeline behaviors for cross-cutting concerns).
- **Exception Hierarchy** -- `ServiceException`, `ValidationException`, `ForbiddenAccessException`, `NotFoundException`, `ApiException` with error codes.
- **Accessors** -- `ICurrentAccountAccessor`, `IAuthenticationHeaderAccessor` for extracting identity from JWT claims.
- **Secrets** -- `SecretsHelper` for reading secrets from environment variables or MongoDB.
- **Typed HTTP Clients** -- NSwag-generated clients for inter-service communication (Identity, UserManagement, Wallet, Notification, BudgetTracker, RiskGames, Portal).
- **Base Controller** -- `BaseApiController` with `IMediator`, `IMapper`, and `ProcessApiCallAsync` for standardized endpoint handling.

### Defender.Kafka

Kafka messaging abstractions built on Confluent.Kafka:

- **DefaultKafkaProducer\<T\>** -- Produces messages with idempotence (`Acks.All`, `EnableIdempotence = true`).
- **DefaultKafkaConsumer\<T\>** -- Subscribes to topics with configurable group IDs and message handlers.
- **KafkaRequestResponseService** -- Synchronous request-response pattern over Kafka using correlation IDs.
- **IKafkaEnvPrefixer** -- Environment-aware topic naming (e.g., `prod_TopicName`, `local_TopicName`).
- **EnsureTopicsCreatedService** -- Background service base class for topic initialization at startup.
- **JSON serialization** via custom `JsonSerializer<T>`.

### Defender.DistributedCache

PostgreSQL-backed distributed cache using Dapper:

- **IDistributedCache** -- Cache-aside pattern with `Add`, `Get` (with optional fetch delegate), `Invalidate`.
- **Expression-based lookups** -- Query cache by expressions rather than just keys.
- **TTL management** -- `PostgresCacheCleanupService` for background cache entry expiration.
- **Convention-based keys** -- `CacheConventionBuilder` for consistent key generation.

---

## Portal Frontend

The Portal frontend is a React 17 Single-Page Application served by the Portal's ASP.NET Core host.

| Aspect | Details |
|--------|---------|
| **Framework** | React 17 with TypeScript |
| **UI Library** | Material UI (MUI) |
| **State** | Redux with `createStore`, `combineReducers`, `redux-thunk` |
| **Routing** | react-router-dom v6 with lazy loading and `Suspense` |
| **i18n** | i18next with `react-i18next` |
| **Auth** | Google OAuth via `@react-oauth/google`, JWT stored in Redux/localStorage |
| **API** | `APICallWrapper` using native `fetch` with Bearer token injection |
| **Dev Proxy** | `setupProxy.js` proxies `/api/**` to ASP.NET Core backend |

### Frontend Pages

- **Account** -- Login, profile management, verification
- **Banking** -- Wallet operations, transactions
- **Budget Tracker** -- Position management, group management, diagrams
- **Games** -- Lottery participation and results
- **Food Advisor** -- Menu upload, AI-powered dish extraction and recommendations
- **Admin** -- User management, banking administration
- **Configuration** -- Health checks, system settings

---

## Communication Patterns

### Synchronous (HTTP)

The Portal (BFF) communicates with all backend services via NSwag-generated typed HTTP clients. Each client is registered in DI with `AddHttpClient<TClient, TImplementation>` and wraps calls in `ExecuteSafelyAsync` for error handling and auth header propagation.

```mermaid
sequenceDiagram
    participant SPA as React SPA
    participant Portal as Portal BFF
    participant Identity as IdentityService
    participant Wallet as WalletService

    SPA->>Portal: POST /api/authorization/login
    Portal->>Identity: POST /api/account/login
    Identity-->>Portal: JWT Token
    Portal-->>SPA: JWT Token

    SPA->>Portal: GET /api/banking/wallet
    Portal->>Wallet: GET /api/wallet/details
    Wallet-->>Portal: Wallet Data
    Portal-->>SPA: Wallet Data
```

### Asynchronous (Kafka)

Event-driven communication for decoupled workflows:

```mermaid
graph LR
    JobScheduler -->|"Scheduled Events"| Kafka["Kafka"]
    Kafka -->|"Lottery Draw Events"| RiskGames
    RiskGames -->|"Transaction Events"| Kafka
    Kafka -->|"Transaction Updates"| Wallet
    FoodAdvisor -->|"Outbox Messages"| Kafka
    Kafka -->|"Parsing/Recommendation Results"| FoodAdvisor
```

Key Kafka flows:
- **Job Scheduling**: `JobSchedulerService` publishes scheduled events (e.g., `ScheduleNewLotteryDraws`, `StartLotteriesProcessing`) to Kafka topics.
- **Lottery Processing**: `RiskGamesService` consumes job events, processes lottery draws, and publishes transaction events.
- **Wallet Updates**: `WalletService` consumes transaction status updates from Kafka.
- **Food Advisor Outbox**: `PersonalFoodAdvisor` uses an outbox pattern with Kafka for menu parsing and recommendation processing.

---

## Data Storage

### MongoDB

Primary data store for all services. Each service uses its own logical database (derived from `MongoDbOptions.GetDatabaseName()`). All repositories extend `BaseMongoRepository<T>` from `Defender.Common`.

- **Local development**: MongoDB 7.0 single-node replica set (`rs0`)
- **Transactions**: Supported via `IClientSessionHandle` and `MongoTransactionHelper`
- **Secrets storage**: `ROSecretRepository` stores encrypted secrets in a shared MongoDB database

### PostgreSQL

Used exclusively for distributed caching via `Defender.DistributedCache`. Provides a `cache_database` with Dapper-based access and TTL cleanup.

---

## Security

### Authentication

- **JWT Bearer**: All services validate JWTs using a shared signing key (`Secret.JwtSecret` from `SecretsHelper`).
- **Google OAuth**: `IdentityService` validates Google tokens and issues platform JWTs.
- **Token Flow**: SPA authenticates via Google -> Portal -> IdentityService -> JWT returned to SPA.

### Authorization

- **Role-based**: `[Auth(Roles.Admin)]`, `[Auth(Roles.SuperAdmin)]` attributes on controllers.
- **Roles**: User, Admin, SuperAdmin (defined in `Defender.Common.Consts`).
- **Authorization Service**: `IAuthorizationCheckingService` validates access levels.

### Secrets Management

- **Environment variables**: Secrets injected via env files (`secrets.local.list`, `secrets.dev.list`) or Kubernetes secrets.
- **MongoDB-backed secrets**: `SecretsHelper` can fall back to reading encrypted secrets from MongoDB.
- **Encryption**: Secrets encrypted with `Defender_App_SecretsEncryptionKey`.
- **Secret Management Tool**: `tools/Defender.SecretManagementService` provides CRUD API for MongoDB-stored secrets.

---

## Infrastructure and Deployment

### Local Development (Docker Compose)

`src/docker-compose.yml` provides three profiles:

| Profile | Purpose | Config |
|---------|---------|--------|
| `debug` | Observability-only tooling (Prometheus/Loki/Promtail/Grafana) without full app stack | Local docker config |
| `local` | Full local stack with Kafka/Zookeeper | `secrets.local.list`, `ASPNETCORE_ENVIRONMENT=Local` |
| `dev` | Services pointing to remote infrastructure | `secrets.dev.list`, `ASPNETCORE_ENVIRONMENT=Dev` |

Infrastructure services (always running):
- **MongoDB 7.0** -- Replica set on port 27017
- **PostgreSQL 16** -- Cache database on port 5432
- **Zookeeper** -- Kafka coordination on port 2181 (local profile only)
- **Kafka** -- Message broker on port 9092 (local profile only)
- **Kafka UI** -- Web UI on port 8080
- **pgAdmin** -- Database admin on port 5050

CarService uses port `47065` in local profile and `49065` in dev profile. Validate profiles separately;
enabling both profiles can bind colliding application host ports.

### Docker Images

Two shared Dockerfiles using multi-stage Alpine-based builds:

- **Dockerfile.Service** -- For all WebApi services. Accepts `SERVICE_DIR` build arg to select the service.
- **Dockerfile.Portal** -- For the Portal. Includes Node.js for SPA build.

### Kubernetes + Helm

- **Shared Helm chart** at `helm/service-template/` with per-service value overrides (`values-identity.yaml`, `values-wallet.yaml`, etc.).
- **Resources**: 125m-250m CPU, 256Mi-512Mi memory per pod.
- **HPA**: Min 1, Max 2 replicas, target CPU 90%.
- **ConfigMap**: `ASPNETCORE_ENVIRONMENT: Prod` and service-specific settings.
- **Secrets**: `Defender_App_MongoDBConnectionString` and `Defender_App_SecretsEncryptionKey` from Kubernetes secrets.
- **CarService**: `values-car.yaml`, release `car-service`, health paths `/health` and `/health/ready`.
  CarService always uses manual ArgoCD sync. Immutable promoted tags remain manual; promotion updates
  values only, and explicit approved manual sync stays separate.

### ArgoCD (GitOps)

- **Application manifests** in `helm/argocd-applications/dev/` -- one per service.
- **Config** in `helm/argocd-config/` -- projects, RBAC, ArgoCD server settings.
- **Sync**: ArgoCD watches the `helm/service-template/` chart with per-service value files and
  auto-syncs enabled apps on changes. CarService always remains manual; immutable image promotion
  updates values only and does not enable auto-sync.

---

## CI/CD Pipeline

### Build and Publish (`docker-build-publish.yml`)

```mermaid
graph LR
    subgraph triggers [Triggers]
        Push["Push to main/develop"]
        Tag["Tag v*"]
        PR["Pull Request"]
        Manual["Manual dispatch"]
    end

    subgraph pipeline [Pipeline]
        ChangeDetect["Change Detection<br/>(skip if src/ unchanged)"]
        TestMatrix["Test Matrix<br/>(13 service entries, xUnit + coverage)"]
        BuildMatrix["Build Matrix<br/>(Docker multi-stage)"]
        Publish["Publish to Docker Hub"]
    end

    triggers --> ChangeDetect
    ChangeDetect --> TestMatrix
    TestMatrix --> BuildMatrix
    BuildMatrix --> Publish
```

- **Matrix**: 13 service entries built and tested independently. This includes Portal and Portal MCP;
  GeneralTestingService remains local-only and excluded.
- **Tests**: `dotnet test` with XPlat Code Coverage per service.
- **Images**: Published to Docker Hub as `defender.<service-name>`.
- **CarService**: Published as `defender.car`; promotion updates `values-car.yaml` after approval.
- **Tags**: Branch name, PR number, semver, SHA, `latest`, timestamped.

### Image Promotion (`promote-image-tag.yml`)

Manual workflow that updates `helm/service-template/values-*.yaml` with a specific image tag, commits,
and pushes. Enabled apps can then sync.

### CarService manual-sync exception

CarService always uses manual ArgoCD sync. Immutable promoted tags remain manual. Required flow: publish an immutable CarService tag, then promotion commits values-car.yaml. After current-task deployment approval, run
manual ArgoCD sync for `car-service`; promotion does not auto-deploy CarService.

---

## Developer Tooling

### Service Template

`src/service-template/` provides a scaffold for creating new services with the standard four-layer architecture, pre-configured DI, JWT auth, Swagger, ProblemDetails, and MongoDB repository patterns. See [`DEVELOPMENT-GUIDE.md`](./DEVELOPMENT-GUIDE.md).

### Scripts

| Script | Purpose |
|--------|---------|
| `generate-main-sln.sh` | Generates the umbrella `Defender.Core.sln` |
| `generate-argocd-apps.sh` | Generates ArgoCD Application manifests |
| `generate-service-matrix.sh` | Outputs service matrix for CI workflows |
| `promote-image-tag.sh` | Updates Helm values with a new image tag |
| `check-nuget-egress.sh` | Verifies NuGet.org is reachable before restore |
| `coverage-dashboard.ps1` | Generates test coverage dashboard |
| `validate-workflow-services.sh` | Validates CI service matrix consistency |

### Tools

- **SecretManagementService** -- Standalone service for managing MongoDB-stored encrypted secrets.
- **SimpleMongoMigrator** -- Database migration tool for MongoDB schema changes.
- **GeneralTestingService** -- End-to-end regression suite that exercises login, wallet, and transfer flows against the full stack.

---

## Domain Workflows

### Personal Food Advisor

Portal acts as BFF for Personal Food Advisor. User preferences, sessions, parsed menu items,
recommendations, and ratings live in Personal Food Advisor storage.

```mermaid
sequenceDiagram
  participant User
  participant Portal
  participant PFA as Personal Food Advisor
  participant Kafka
  participant Worker
  participant HF as HuggingFace
  User->>Portal: Create session and upload 1-10 images
  Portal->>PFA: Create, upload, request parsing
  PFA->>Kafka: MenuParsingRequested
  Worker->>HF: Extract dish names
  Worker->>PFA: ParsedItems, Status=Review
  Portal->>PFA: Poll session every 2 seconds
  User->>Portal: Confirm edited menu
  Portal->>PFA: Confirm and request recommendations
  PFA->>Kafka: RecommendationsRequested
  Worker->>HF: Rank dishes
  Worker->>PFA: RankedItems
  Portal->>PFA: Poll every 5 seconds, at most 36 times
  User->>Portal: Submit rating
```

Portal routes under `/api/foodAdvisor` proxy authenticated calls to PFA `/api/V1` endpoints for
preferences, session creation/read, upload, confirmation, parsing requests, recommendation
requests/results, and ratings. Kafka topics are
`personal-food-advisor_menu-parsing-requested` and
`personal-food-advisor_recommendations-requested`; consumer groups end in `-parsing` and
`-recommendations`. Consumers start after a five-second delay.

Session states: `Uploaded`, `Parsing`, `Review`, `Failed`, and `Confirmed`. New-session polling stops
at `Review` or `Failed`. Recommendation polling stops when results arrive or after about three
minutes. Required configuration includes Kafka, MongoDB, HuggingFace options, JWT secret, MongoDB
connection string, and HuggingFace API key. Without API key, parsing may yield an empty list and
recommendations fall back to confirmed dish order.

### Travel Calendar

`Defender.TravelCalendarService` owns events, must-visit queue, POIs, shared participants, vehicle
settings, calculated budget, page theme, and packing list. Portal is BFF only.

Mongo databases follow `{Environment}_Defender_TravelCalendarService`; collections are
`TravelCalendars` and `TravelEvents`. `ux_user_id` enforces one calendar shell per user. Shared
events are canonical roots with owner and participant indexes. Calendar mutations use calendar
`expectedVersion`; shared-event changes use event `expectedVersion`. Stale requests return
`409 TRAVEL_CALENDAR_VERSION_CONFLICT`.

Transport cost is server-derived as `distanceKm / 100 * 12 L * 6.60 PLN`, rounded to two decimals.
All event types include other costs; overnight trips also include hotel. Client calculations are
editor previews only.

Authenticated `User` routes under `/api/V1/travel-calendar` load the snapshot and mutate theme,
queued trips, events, auto-scheduling, POIs, participants, participation state, and packing items.
Only `GET /health` is public. Validation returns `422`; missing nested resources `404`; overlaps,
no free slot, and stale versions `409`, with stable codes in ProblemDetails `extensions.code`.

Local endpoints: service `http://localhost:47064`, Swagger `/swagger`, Portal page
`http://localhost:47053/travel-calendar`. CI publishes
`defendersd/defender.travel-calendar`; ArgoCD Application `travel-calendar` uses
`values-travel-calendar.yaml`. Deploy service before Portal. Image tags can roll back independently;
schema changes are additive/versioned.

---

## Architecture Risk Register

Snapshot originally reviewed 2026-03-08. Revalidate each item against current code before acting.

### Critical

1. **Missing endpoint authorization.** Intended role attributes were commented out in job
   management, general testing, and secret-management controllers. Restore Admin/SuperAdmin
   policies and protect them with controller tests; use environment policy wiring for local bypasses.
2. **Cross-platform admin token minting.** Shared symmetric JWTs, disabled audience validation, and
   internal tokens containing human admin roles allow broad privilege escalation. Separate user and
   service identity, use narrow audiences/scopes, and prefer asymmetric service credentials.

### High

1. Identity startup used `.Result` for secret retrieval. Keep startup async or use established sync
   helper consistently.
2. Kafka request-response creates producer/consumer pairs per request and can race on shared reply
   topics/groups. Reuse clients and dispatch correlated replies through isolated subscriptions.
3. Observability lacked centralized logs, traces, and metrics at review time. Metrics/logging rollout
   now exists; distributed tracing and live coverage still require verification.
4. Thirty-day JWTs had no server-side revocation; logout cleared only browser cookie. Use short
   access tokens, rotated refresh tokens, and session revocation.
5. Portal returned JWTs to browser JavaScript despite cookie auth. Stop normal SPA token exposure;
   use one-time exchange codes for popup SSO.

### Medium

1. Redux migration mixes typed hooks with legacy `connect` plumbing.
2. Portal remains on React 17, Create React App, and TypeScript 4.7-era tooling.
3. Widespread frontend `any` weakens refactor safety.
4. Many service solutions omit their test projects.
5. No shared API integration, contract, or cross-service smoke-test harness was identified.
6. `BaseMongoRepository` read task results through `.Result` after `Task.WhenAll`; keep flow fully
   awaited.

### Low

1. Shared frontend fetch wrapper lacks `AbortSignal` support.
2. BudgetTracker infrastructure contains obsolete commented registrations.
3. Some WebApi services still name registration methods `AddWebUIServices`.
4. Portal config contains deploy-specific values in checked-in JSON.
5. `BaseMongoRepository` constructor uses redundant null-coalescing assignment.
6. `LocalSecretsHelper` remains duplicated across services; move common behavior to
   `Defender.Common` while retaining service-specific secret enums.
