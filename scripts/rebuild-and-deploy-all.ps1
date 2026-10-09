param(
    [string]$ForgejoUrl = "https://git.home.coded-by-danil.dev",
    [string]$Repo = "danil/Defender.MonoRepo",
    [string]$Ref = "main",
    [int]$TimeoutMinutes = 60,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
$terminalRunStatuses = @("success", "failure", "cancelled", "skipped")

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

function Start-Workflow([string]$Workflow, [hashtable]$Inputs) {
    Write-Host "POST /repos/$Repo/actions/workflows/$Workflow/dispatches ref=$Ref inputs=$(($Inputs.GetEnumerator() | Sort-Object Name | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join ',')"
    if ($DryRun) { return $null }
    $run = Invoke-Forgejo "POST" "/repos/$Repo/actions/workflows/$Workflow/dispatches" @{ ref = $Ref; inputs = $Inputs; return_run_info = $true }
    if (-not $run.id) { throw "Workflow '$Workflow' dispatch returned no run info." }
    return $run
}

function Wait-Run([long]$RunId) {
    $deadline = (Get-Date).AddMinutes($TimeoutMinutes)
    do {
        $run = Invoke-Forgejo "GET" "/repos/$Repo/actions/runs/$RunId"
        if ($run.status -in $terminalRunStatuses) { break }
        Start-Sleep -Seconds 10
    } while ((Get-Date) -lt $deadline)
    if ($run.status -ne "success") {
        throw "Docker build run $RunId ended with status '$($run.status)': $($run.html_url). Image promotion was not started."
    }
}

if (-not $DryRun -and [string]::IsNullOrWhiteSpace($env:FORGEJO_TOKEN)) {
    throw "Environment variable FORGEJO_TOKEN is required."
}

if ($Ref -match "^[a-fA-F0-9]{40}$") {
    $fullSha = $Ref
} else {
    & git fetch origin $Ref | Out-Null
    $fullSha = (& git rev-parse "origin/$Ref").Trim()
}

$sha = $fullSha.Substring(0, 7)
$imageTag = "sha-$sha"

Write-Host "Dispatching rebuild for all services on '$Ref'."
$buildRun = Start-Workflow "docker-build-publish.yml" @{ service = "ALL"; force_build = "true" }

if ($DryRun) {
    Write-Host "Would wait for successful docker-build-publish.yml run before promotion."
} else {
    Write-Host "Waiting for Docker build run $($buildRun.id)."
    Wait-Run $buildRun.id
}

Write-Host "Dispatching deploy for all services with image tag '$imageTag'."
$null = Start-Workflow "promote-image-tag.yml" @{ service = "ALL"; image_tag = $imageTag }

Write-Host "Build completed and deployment promotion was dispatched."
