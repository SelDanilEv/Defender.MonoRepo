# Repository automation

Use these wrappers first. They keep successful output compact and expose only the failing log tail.

## Local Aspire verification

Start local stack with `dotnet run --project src/Defender.AppHost/Defender.AppHost.csproj`, then run:

```powershell
powershell -NoProfile -File scripts/verify-aspire.ps1
```

Verifier checks 13 API `/health/ready` endpoints, Portal React UI at `/`, and MCP `/health/ready`. It calls `127.0.0.1` only. It prints one bounded result per endpoint and exits nonzero on any failure. Each request has five-second timeout by default.

To stop the local AppHost and clean up only exited containers owned by this checkout, run from repository root:

```powershell
powershell -NoProfile -File scripts/stop-aspire.ps1
```

It runs `aspire stop --apphost` before Docker cleanup, aborts on stop failure, and matches exact owner and AppHost project path hash labels. It does not remove volumes. Older unlabeled containers are not selected. Mocked checks run with `powershell -NoProfile -File scripts/tests/stop-aspire.Tests.ps1`.

Use `-ApiPorts` with exactly 13 unique, comma-separated local API ports, `-PortalUiPort`, and `-McpPort` for custom ports. Set `-TimeoutSeconds` from 1 to 30 per request. Example:

```powershell
powershell -NoProfile -File scripts/verify-aspire.ps1 -ApiPorts '47150,47151,47152,47153,47157,47158,47159,47160,47161,47162,47163,47164,47165' -PortalUiPort 47154 -McpPort 47156 -TimeoutSeconds 3
```

## Portal verification

```powershell
# Full frontend gate
powershell -NoProfile -File scripts/verify-portal.ps1

# Full gate plus browser journeys
powershell -NoProfile -File scripts/verify-portal.ps1 -IncludeE2E

# Fast iteration for one test file
powershell -NoProfile -File scripts/verify-portal.ps1 -TestPath src/components/LogoSign/index.test.tsx
```

Default verification runs TypeScript, zero-warning ESLint, UI review tests, the UI audit, Vitest, Vite build, and npm audit. `-TestPath` runs only the named test. On success, output is two lines; on failure, the script prints the failing step and last 80 log lines.

The UI audit compares findings against the exact path, rule, source-line fingerprint, and occurrence count in `src/Defender.Portal/src/WebUI/ClientApp/scripts/review-ui-baseline.json`. New findings fail the gate. Remove baseline entries as existing findings are fixed.

## Portal deployment

Deployment is preview-only unless `-Execute` is present:

```powershell
powershell -NoProfile -File scripts/deploy-portal.ps1
powershell -NoProfile -File scripts/deploy-portal.ps1 -Execute
powershell -NoProfile -File scripts/deploy-portal.ps1 -Execute -SkipLiveCheck
```

Preview is read-only (it checks Forgejo auth with a GET when `FORGEJO_TOKEN` is set). Before `-Execute`, ask for and receive explicit user approval in the current task; a request to implement, commit, or use `main` is not approval. Execution requires a clean `main`, `FORGEJO_TOKEN` set in the environment, Python with `paramiko`, and ignored HomeServer credentials at `E:\MyApps\Defender.HomeServer\credsrgo-cd.config`.

The script fails before pushing when the push contains no Portal build input change. Otherwise it pushes `main` and does not dispatch anything: the push triggers one `docker-build-publish.yml` run that tests and builds only the changed services and, for Portal, promotes the tag in the same run (job `promote-portal`, commit `chore(deploy): promote Defender.Portal to <tag> on main [skip ci]`). The script finds that run through `GET /repos/{repo}/actions/runs` by matching `commit_sha` equal to the pushed head SHA and `event` equal to `push` (run listings leave `head_sha` blank), waits for it, derives the `YYYYMMDD-runnumber_version` tag from the run's `index_in_repo` and the Portal `package.json` version (for example `20260712-208_1.3.0`), confirms it on Docker Hub, waits for ArgoCD, then verifies the deployed image and public Portal/health routes. Secrets are never printed.

## CI workflow behavior

`docker-build-publish.yml` computes the changed services in `check-changes` (`scripts/detect-changed-services.sh`, catalog in `.github/ci/services.json`). A change under `src/Defender.<Service>/` or that service's Dockerfile selects that service; changes to `src/Defender.Common`, `src/Defender.Kafka`, `src/Defender.DistributedCache`, `src/Directory.*`, `src/*.props` or the workflow itself select all services. Empty selection skips the test and build jobs. `test-shared-libraries`, `portal-frontend-quality` and `portal-mcp-quality` always start and skip their steps when their inputs did not change: Forgejo skips `build-and-publish` (dynamic matrix from `needs`) whenever one of its `needs` is skipped at job level, ignoring its `if`. The Portal promote commit carries `[skip ci]` so it does not start another run.

The push security gate scans only the pushed commit range with gitleaks (`HEAD~1..HEAD` when the push has no usable `before`), audits NuGet packages only for changed services (all when shared libraries changed), and runs Helm lint and the Trivy config scan only when `helm/`, a Dockerfile under `src/`, or `.github/workflows/` changed.

On-demand inputs of `workflow_dispatch` (Forgejo UI: Actions > Build and Publish Docker Images > Run workflow, or `POST /repos/{repo}/actions/workflows/docker-build-publish.yml/dispatches` with `{"ref":"main","inputs":{...}}`; boolean inputs are passed as the strings `"true"`/`"false"`):

- `full_security_scan=true`: full-history gitleaks, all-project NuGet audit, Helm lint and Trivy config scan.
- `run_e2e=true`: Playwright Chromium install and Portal browser smoke tests (otherwise only typecheck, lint, unit tests and build run).
- `service` (default `ALL`): the service to test and build; independent of the two flags above. `force_build` is deprecated and ignored.

## Token-efficient agent workflow

- Read root instructions plus only the nearest service instructions.
- Run targeted tests while iterating; run the compact full wrapper before completion.
- Do not stream successful build, test, workflow-watch, or Kubernetes logs.
- On failure, report command, exit code, decisive error, and bounded log tail.
- Report final evidence as counts/statuses, not raw logs.
