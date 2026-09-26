# Repository automation

Use these wrappers first. They keep successful output compact and expose only the failing log tail.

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

Preview is read-only. Before `-Execute`, ask for and receive explicit user approval in the current task; a request to implement, commit, or use `main` is not approval. Execution requires a clean `main`, authenticated `gh`, Python with `paramiko`, and ignored HomeServer credentials at `E:\MyApps\Defender.HomeServer\creds\argo-cd.config`. It pushes `main`, dispatches a Portal-only image build, reads its published `YYYYMMDD-build_version` tag (for example `20260712-208_1.3.0`), promotes that tag, waits for ArgoCD, then verifies the deployed image and public Portal/health routes. Secrets are never printed.

## Token-efficient agent workflow

- Read root instructions plus only the nearest service instructions.
- Run targeted tests while iterating; run the compact full wrapper before completion.
- Do not stream successful build, test, workflow-watch, or Kubernetes logs.
- On failure, report command, exit code, decisive error, and bounded log tail.
- Report final evidence as counts/statuses, not raw logs.
