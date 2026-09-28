param(
    [string]$AppHostProjectPath
)

function Get-AspireCheckoutHash {
    param(
        [Parameter(Mandatory = $true)]
        [string]$ProjectPath
    )

    $canonicalPath = [IO.Path]::GetFullPath($ProjectPath).ToUpperInvariant()
    $pathBytes = [Text.Encoding]::UTF8.GetBytes($canonicalPath)
    $sha256 = [Security.Cryptography.SHA256]::Create()

    try {
        $hashBytes = $sha256.ComputeHash($pathBytes)
        return [BitConverter]::ToString($hashBytes).Replace('-', '').ToLowerInvariant()
    }
    finally {
        $sha256.Dispose()
    }
}

function Get-DockerLabelValue {
    param(
        [object]$Labels,
        [string]$LabelName
    )

    if ($null -eq $Labels) {
        return $null
    }

    if ($Labels -is [Collections.IDictionary]) {
        return $Labels[$LabelName]
    }

    $property = $Labels.PSObject.Properties[$LabelName]
    if ($null -ne $property) {
        return $property.Value
    }

    return $null
}

function Get-OwnedExitedContainerIds {
    param(
        [object[]]$Containers,
        [string]$OwnerLabelKey,
        [string]$OwnerLabelValue,
        [string]$CheckoutHashLabelKey,
        [string]$CheckoutHash
    )

    $containerIds = [Collections.Generic.List[string]]::new()
    foreach ($container in $Containers) {
        $containerId = [string]$container.Id
        if ($containerId -notmatch '^[0-9a-fA-F]{12,64}$' -or
            [string]$container.State.Status -cne 'exited' -or
            (Get-DockerLabelValue $container.Config.Labels $OwnerLabelKey) -cne $OwnerLabelValue -or
            (Get-DockerLabelValue $container.Config.Labels $CheckoutHashLabelKey) -cne $CheckoutHash) {
            continue
        }

        $containerIds.Add($containerId)
    }

    return $containerIds.ToArray()
}

function Invoke-AspireDockerCommand {
    param(
        [string]$FilePath,
        [string[]]$ArgumentList,
        [scriptblock]$CommandRunner
    )

    if ($null -ne $CommandRunner) {
        $output = & $CommandRunner -FilePath $FilePath -ArgumentList $ArgumentList
        return [pscustomobject]@{ Output = @($output) }
    }

    $output = & $FilePath @ArgumentList 2>&1
    $exitCode = $LASTEXITCODE
    if ($exitCode -ne 0) {
        throw "$FilePath exited with code $exitCode. Cleanup stopped."
    }

    return [pscustomobject]@{ Output = @($output) }
}

function Invoke-AspireStopCleanup {
    param(
        [Parameter(Mandatory = $true)]
        [string]$ProjectPath,
        [scriptblock]$CommandRunner
    )

    $canonicalProjectPath = [IO.Path]::GetFullPath($ProjectPath)
    $checkoutHash = Get-AspireCheckoutHash -ProjectPath $canonicalProjectPath
    $ownerLabelKey = 'com.defender.apphost.owner'
    $ownerLabelValue = 'defender-mono-repo'
    $checkoutHashLabelKey = 'com.defender.apphost.checkout-sha256'

    Invoke-AspireDockerCommand -FilePath 'aspire' -ArgumentList @('stop', '--apphost', $canonicalProjectPath) -CommandRunner $CommandRunner | Out-Null

    $candidateResult = Invoke-AspireDockerCommand -FilePath 'docker' -ArgumentList @(
        'ps', '--all', '--quiet', '--no-trunc',
        '--filter', "label=$ownerLabelKey=$ownerLabelValue",
        '--filter', "label=$checkoutHashLabelKey=$checkoutHash"
    ) -CommandRunner $CommandRunner
    $candidateOutput = @($candidateResult.Output)
    $candidateIds = @($candidateOutput | ForEach-Object { ([string]$_).Trim() } | Where-Object { $_ })

    foreach ($candidateId in $candidateIds) {
        if ($candidateId -notmatch '^[0-9a-fA-F]{12,64}$') {
            throw 'Docker returned an invalid container ID. Cleanup stopped.'
        }
    }

    $inspectedContainers = [Collections.Generic.List[object]]::new()
    foreach ($candidateId in $candidateIds) {
        $inspectResult = Invoke-AspireDockerCommand -FilePath 'docker' -ArgumentList @(
            'inspect', '--format', '{{json .}}', $candidateId
        ) -CommandRunner $CommandRunner
        $inspectOutput = @($inspectResult.Output)

        if ($inspectOutput.Count -ne 1) {
            throw 'Docker inspect returned an unexpected result. Cleanup stopped.'
        }

        $inspectJson = [string]$inspectOutput[0]
        try {
            $inspectedContainers.Add(($inspectJson | ConvertFrom-Json))
        }
        catch {
            throw 'Docker inspect returned invalid JSON. Cleanup stopped.'
        }
    }

    $containerIds = @(Get-OwnedExitedContainerIds `
        -Containers $inspectedContainers.ToArray() `
        -OwnerLabelKey $ownerLabelKey `
        -OwnerLabelValue $ownerLabelValue `
        -CheckoutHashLabelKey $checkoutHashLabelKey `
        -CheckoutHash $checkoutHash)

    if ($containerIds.Count -gt 0) {
        Invoke-AspireDockerCommand -FilePath 'docker' -ArgumentList (@('rm') + $containerIds) -CommandRunner $CommandRunner | Out-Null
    }

    return [pscustomobject]@{
        CheckoutHash = $checkoutHash
        RemovedContainerIds = $containerIds
    }
}

if ($MyInvocation.InvocationName -ne '.') {
    if ([string]::IsNullOrWhiteSpace($AppHostProjectPath)) {
        $AppHostProjectPath = Join-Path $PSScriptRoot '..\src\Defender.AppHost\Defender.AppHost.csproj'
    }

    if (-not (Test-Path -LiteralPath $AppHostProjectPath -PathType Leaf)) {
        throw "AppHost project was not found: $AppHostProjectPath"
    }

    $result = Invoke-AspireStopCleanup -ProjectPath $AppHostProjectPath
    Write-Host "Removed $($result.RemovedContainerIds.Count) stopped containers owned by checkout $($result.CheckoutHash)."
}
