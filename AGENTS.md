# Repository Guidelines

## Project Structure & Module Organization
- `src/` contains production microservices and shared libraries (`Defender.Common`, `Defender.Kafka`, `Defender.DistributedCache`).
- Each service follows layered structure under `src/Defender.<Service>/src/`: `Application`, `Domain`, `Infrastructure`, and `WebApi`/`WebUI`.
- Service tests live next to code in `*.Tests` projects (example: `src/Defender.PersonalFoodAdvisor/src/Defender.PersonalFoodAdvisor.Tests`).
- `tools/` contains support apps (for example, secret management and Mongo migration tools).
- `helm/` stores Kubernetes/ArgoCD manifests; `scripts/` contains automation; `secrets/` stores local env-file templates.
- `src/Defender.AppHost/` contains local .NET Aspire orchestration for Portal services.
- For service-specific guidance, check that service’s local `AGENTS.md` when present.

## Build, Test, and Development Commands
- Restore/build a service:
  - `dotnet restore src/Defender.WalletService/Defender.WalletService.sln`
  - `dotnet build src/Defender.WalletService/Defender.WalletService.sln -c Debug`
- Run tests:
  - `dotnet test src/Defender.WalletService/Defender.WalletService.sln`
  - or target a test project directly with `dotnet test <path-to-*.Tests.csproj>`.
- Run local infrastructure/services via Docker:
  - `docker compose -f src/docker-compose.yml --profile local up -d --build`
  - `docker compose -f src/docker-compose.yml down`
- Portal frontend (if needed): `cd src/Defender.Portal/src/WebUI/ClientApp && npm install && npm start`.
- Start local Portal stack with Aspire CLI 13.5.4: set `DEFENDER_LOCAL_SECRETS_FILE` to the absolute local secrets file path, change to `src/Defender.AppHost`, then run `aspire run --apphost .\Defender.AppHost.csproj`. The CLI config selects `Development` and enables persistent AppHost User Secrets. Direct DLL runs must set `DOTNET_ENVIRONMENT`, `ASPNETCORE_ENVIRONMENT`, and `ASPIRE_ENVIRONMENT` to `Development`.
- Check local Aspire endpoints: `powershell -NoProfile -File scripts/verify-aspire.ps1`.
- Compact Portal verification: `powershell -NoProfile -File scripts/verify-portal.ps1` (`-IncludeE2E` for browser journeys, `-TestPath <path>` for one test file).
- Guarded Portal deployment: preview with `powershell -NoProfile -File scripts/deploy-portal.ps1`; after explicit user approval, mutate Forgejo/ArgoCD with `powershell -NoProfile -File scripts/deploy-portal.ps1 -Execute` (needs `FORGEJO_TOKEN` in the environment; the scripts call the Forgejo API, not `gh`). The script only pushes and watches the single push-triggered CI run, which builds changed services and promotes Portal itself; CI details and the on-demand `full_security_scan` / `run_e2e` dispatch inputs are in `scripts/README.md`.

## Token-Efficient Agent Workflow
- For Portal work, use `scripts/verify-portal.ps1` instead of streaming raw npm command output. Successful runs should be reported from its compact summary; expand only the failing step's bounded log tail.
- Stop Compose local profile before Aspire launch because both use overlapping ports. Aspire verifier checks loopback only and never probes production.
- **Graphify knowledge graph:** After a large architectural, cross-service, infrastructure, or documentation change, refresh the root graph with `/graphify . --no-viz` (PowerShell: `graphify . --no-viz`). If a graph already exists, use the incremental `/graphify . --update --no-viz` flow. Review Graphify's health diagnostic, then stage only `graphify-out/graph.json` and `graphify-out/GRAPH_REPORT.md`; do not generate or commit HTML, caches, or hooks.
- Do not push `main` when it triggers image publication, dispatch build/publish workflows, promote images, mutate Forgejo/ArgoCD, inspect production runtime state, or run public production smoke tests by default. Before any of those steps, ask for and receive explicit user approval in the current task; a request to implement a change, commit it, or use `main` is not approval.
- Use `scripts/deploy-portal.ps1` for Portal build/promotion/live verification only after explicit user approval. Always run preview first; `-Execute` is required for external writes.
- Read this file and only the nearest relevant `AGENTS.md`/README files. Avoid re-reading unrelated service documentation.
- During long Forgejo/Argo waits, report state transitions only. Do not repeat unchanged status or raw workflow logs.
- CI runs on Forgejo Actions (`https://git.home.coded-by-danil.dev`, repo `danil/Defender.MonoRepo`) on the self-hosted runner in LXC 107 `ci-runner` on the home server. Workflow logs are available only in the Forgejo web UI (no logs API). Repository secrets live in Forgejo repo Settings > Actions > Secrets.
- Final reports should contain test counts, build/audit status, workflow IDs, deployed image, and live HTTP status—not full command output.

## Coding Style & Naming Conventions
- Follow `src/.editorconfig`: LF line endings, final newline, 4-space indentation for C#.
- Use block-scoped namespaces and place `using` directives outside namespaces.
- Prefer `var` in most cases.
- Naming: interfaces start with `I`; types/methods/properties use `PascalCase`; keep namespaces aligned with folder paths.
- Frontend: reuse existing shared components whenever possible and keep a single standard implementation for each UI element type across the app. Only introduce a second variant when the user explicitly asks for it.
- Frontend: for React UI work in `Defender.Portal`, use Material UI (`@mui/material`, `@mui/icons-material`) as the default component library and styling base unless the user explicitly asks for something else.

## Testing Guidelines
- Primary test stack is xUnit with Moq.
- Name tests with `Method_WhenCondition_ExpectedResult`.
- Add or update tests for behavior changes in Application/Infrastructure layers before opening a PR.
- **Unit test layout**: For each `Defender.<Service>`, keep tests under `src/Defender.<Service>/src/Tests/` with this layout:
  - `Services/` — application service tests
  - `Handlers/` — MediatR command/query handler tests
  - `Validators/` — FluentValidation validator tests
  - `Models/` — request/DTO mapping tests
  - `Domain/` — entity and helper tests
  - `Infrastructure/Clients/` — external API wrapper tests
  - `Infrastructure/Mappings/` — AutoMapper profile tests
  - `Controllers/` — WebApi controller tests
  Use `.cursor/skills/generate-unit-tests/SKILL.md` for full patterns and coverage goals.

## Commit & Pull Request Guidelines
- Use imperative commit subjects (`Add...`, `Update...`, `Fix...`); Conventional Commit prefixes are used for chores/deploy (example: `chore(deploy): ...`).
- Keep commits scoped to one logical change.
- PRs should include: purpose, impacted services, test evidence (`dotnet test`/compose checks), and linked issue/ticket.
- Include request/response examples or screenshots when API contracts or UI behavior change.

## Security & Configuration Tips
- Never commit secrets. Use `secrets/secrets.local.list` or `secrets/secrets.dev.list`.
- Validate environment-specific settings (`appsettings.Local.json`, `appsettings.Dev.json`, etc.) before deployment.
