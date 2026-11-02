[CmdletBinding()]
param(
    [string]$ForgejoUrl = "https://git.home.coded-by-danil.dev",
    [string]$Repo = "danil/Defender.MonoRepo",
    [string]$Ref = "main",
    [string]$HomeServerRoot = "E:\MyApps\Defender.HomeServer",
    [int]$TimeoutMinutes = 90,
    [switch]$SkipLiveCheck,
    [switch]$Execute
)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$liveScript = Join-Path $PSScriptRoot "portal-live-status.py"
$portalPackagePath = Join-Path $repoRoot "src\Defender.Portal\src\WebUI\ClientApp\package.json"
$dockerHubTagsUrl = "https://hub.docker.com/v2/repositories/defendersd/defender.portal/tags"
$portalBuildInputPattern = '^(src/Defender\.Portal/|src/Dockerfile\.Portal$|src/Defender\.(Common|Kafka|DistributedCache)/|src/Directory\.|src/[^/]*\.props$|\.github/workflows/docker-build-publish\.yml$|\.github/ci/services\.json$|scripts/detect-changed-services\.sh$)'
$terminalRunStatuses = @("success", "failure", "cancelled", "skipped")

function Require-Command([string]$Name) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "Required command '$Name' was not found."
    }
}

function Require-ForgejoToken {
    if ([string]::IsNullOrWhiteSpace($env:FORGEJO_TOKEN)) {
        throw "Environment variable FORGEJO_TOKEN is required."
    }
}

function Invoke-SilentNative([scriptblock]$Command) {
    $previousPreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = "Continue"
        & $Command *> $null
        return $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previousPreference
    }
}

function Invoke-Forgejo([string]$Method, [string]$Path, $Body = $null) {
    $request = @{
        Method  = $Method
        Uri     = "$ForgejoUrl/api/v1$Path"
        Headers = @{ Authorization = "token $env:FORGEJO_TOKEN" }
    }
    if ($null -ne $Body) {
        $request.Body = $Body | ConvertTo-Json -Depth 5 -Compress
        $request.ContentType = "application/json"
    }
    Invoke-RestMethod @request
}

function Test-ForgejoAuth {
    try {
        $null = Invoke-Forgejo "GET" "/user"
        return $true
    } catch {
        return $false
    }
}

# Forgejo run listings leave head_sha blank, so match on commit_sha + event=push, newest first.
function Find-PushRun([string]$CommitSha) {
    $deadline = (Get-Date).AddMinutes(5)
    do {
        $runs = (Invoke-Forgejo "GET" "/repos/$Repo/actions/runs?limit=30").workflow_runs
        $match = $runs |
            Where-Object { $_.commit_sha -eq $CommitSha -and $_.event -eq "push" } |
            Sort-Object { [long]$_.id } -Descending |
            Select-Object -First 1
        if ($match) { return $match }
        Start-Sleep -Seconds 5
    } while ((Get-Date) -lt $deadline)
    throw "No push-triggered workflow run found for commit $CommitSha."
}

function Assert-PortalChangeInPush {
    if ((Invoke-SilentNative { & git fetch origin $Ref }) -ne 0) { throw "git fetch failed." }
    $changed = @(& git diff --name-only "origin/$Ref" HEAD)
    if ($changed.Count -eq 0) { throw "Nothing to push: HEAD already matches origin/$Ref." }
    if (-not ($changed | Where-Object { $_ -match $portalBuildInputPattern })) {
        throw "The push contains no Portal build input change, so CI would build no Portal image."
    }
}

function Get-PublishedImageTag($BuildRun) {
    $run = Invoke-Forgejo "GET" "/repos/$Repo/actions/runs/$($BuildRun.id)"
    $version = (Get-Content -Raw -LiteralPath $portalPackagePath | ConvertFrom-Json).version
    $buildDates = @($run.created, $run.stopped) |
        Where-Object { $_ } |
        ForEach-Object { ([datetime]$_).ToUniversalTime().ToString("yyyyMMdd") } |
        Select-Object -Unique
    foreach ($buildDate in $buildDates) {
        $tag = "$buildDate-$($BuildRun.index_in_repo)_$version"
        try {
            $null = Invoke-RestMethod -Uri "$dockerHubTagsUrl/$tag"
            return $tag
        } catch {
            continue
        }
    }
    throw "No Portal release tag for build run '$($BuildRun.id)' found on Docker Hub."
}

function Watch-Run([long]$RunId, [string]$Label) {
    $deadline = (Get-Date).AddMinutes($TimeoutMinutes)
    do {
        $run = Invoke-Forgejo "GET" "/repos/$Repo/actions/runs/$RunId"
        if ($run.status -in $terminalRunStatuses) { break }
        Start-Sleep -Seconds 10
    } while ((Get-Date) -lt $deadline)
    if ($run.status -ne "success") {
        Write-Host "PORTAL_DEPLOY FAIL step=$Label run=$RunId status=$($run.status) url=$($run.html_url)" -ForegroundColor Red
        exit 1
    }
    Write-Host "PORTAL_DEPLOY PASS step=$Label run=$RunId"
}

Require-Command "git"
Push-Location $repoRoot
try {
    $branch = (& git branch --show-current).Trim()
    $headSha = (& git rev-parse HEAD).Trim()
    $shortSha = $headSha.Substring(0, 7)
    $imageTag = "CI-published-release-tag"

    if (-not $Execute) {
        $auth = if ([string]::IsNullOrWhiteSpace($env:FORGEJO_TOKEN)) { "token-missing" } elseif (Test-ForgejoAuth) { "ok" } else { "failed" }
        Write-Host "PORTAL_DEPLOY PREVIEW"
        Write-Host "forgejo=$ForgejoUrl repo=$Repo ref=$Ref branch=$branch head=$shortSha image=$imageTag auth=$auth"
        Write-Host "would=push,find push-triggered run for head $shortSha (build and promote run inside it),live-check"
        Write-Host "Run again with -Execute to mutate Forgejo and ArgoCD state."
        exit 0
    }

    Require-ForgejoToken
    if ($branch -ne $Ref) { throw "Current branch '$branch' must match ref '$Ref'." }
    if (& git status --porcelain) { throw "Worktree must be clean before deployment." }

    if (-not (Test-ForgejoAuth)) { throw "Forgejo authentication failed." }

    Assert-PortalChangeInPush

    if ((Invoke-SilentNative { & git push origin $Ref }) -ne 0) { throw "git push failed." }

    $buildRun = Find-PushRun $headSha
    Write-Host "PORTAL_DEPLOY RUN id=$($buildRun.id) url=$($buildRun.html_url)"
    Watch-Run $buildRun.id "build-and-promote"
    $imageTag = Get-PublishedImageTag $buildRun

    if (-not $SkipLiveCheck) {
        Require-Command "python"
        $liveJson = & python $liveScript --home-server-root $HomeServerRoot --expected-tag $imageTag --timeout-seconds ($TimeoutMinutes * 60)
        if ($LASTEXITCODE -ne 0) { throw "Live Portal verification failed." }
        $live = $liveJson | ConvertFrom-Json
        Write-Host "PORTAL_DEPLOY PASS live image=$($live.image) portal=$($live.portal_http) health=$($live.health_http)"
    }

    Write-Host "PORTAL_DEPLOY PASS head=$shortSha image=$imageTag run=$($buildRun.id)"
} finally {
    Pop-Location
}
