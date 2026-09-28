$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\stop-aspire.ps1')

function Assert-True {
    param([bool]$Condition, [string]$Message)
    if (-not $Condition) {
        throw $Message
    }
}

function Assert-Equal {
    param([object]$Expected, [object]$Actual, [string]$Message)
    if ($Expected -cne $Actual) {
        throw "$Message Expected '$Expected', got '$Actual'."
    }
}

function New-ContainerRecord {
    param(
        [string]$Id,
        [string]$Status,
        [hashtable]$Labels
    )

    return [pscustomobject]@{
        Id = $Id
        State = [pscustomobject]@{ Status = $Status }
        Config = [pscustomobject]@{ Labels = $Labels }
    }
}

$testsPassed = 0
$expectedHash = '30c81e260ce51752345b2dc28d2fea9caf93a66caf7f3b9d987bf53f4319b4e5'
$projectPath = 'C:\CHECKOUT\src\Defender.AppHost\Defender.AppHost.csproj'
$checkoutHash = Get-AspireCheckoutHash -ProjectPath $projectPath
Assert-Equal $expectedHash $checkoutHash 'PowerShell checkout hash must match the C# canonical path hash.'
$testsPassed++

$ownerKey = 'com.defender.apphost.owner'
$ownerValue = 'defender-mono-repo'
$hashKey = 'com.defender.apphost.checkout-sha256'
$validLabels = @{
    $ownerKey = $ownerValue
    $hashKey = $checkoutHash
}
$records = @(
    (New-ContainerRecord ('a' * 64) 'exited' $validLabels),
    (New-ContainerRecord ('b' * 64) 'exited' @{$ownerKey = 'other'; $hashKey = $checkoutHash}),
    (New-ContainerRecord ('c' * 64) 'exited' @{}),
    (New-ContainerRecord ('d' * 64) 'running' $validLabels),
    (New-ContainerRecord ('e' * 64) 'exited' @{$ownerKey = $ownerValue; $hashKey = ('0' * 64)})
)
$matchedIds = @(Get-OwnedExitedContainerIds -Containers $records -OwnerLabelKey $ownerKey -OwnerLabelValue $ownerValue -CheckoutHashLabelKey $hashKey -CheckoutHash $checkoutHash)
Assert-Equal 1 $matchedIds.Count 'Only exact-owner exited containers may match.'
Assert-Equal ('a' * 64) $matchedIds[0] 'The matching stopped container ID must be retained.'
$testsPassed++

$calls = [Collections.Generic.List[object]]::new()
$failingRunner = {
    param($FilePath, $ArgumentList)
    $calls.Add([pscustomobject]@{ FilePath = $FilePath; Arguments = @($ArgumentList) })
    if ($FilePath -eq 'aspire') {
        throw 'simulated stop failure'
    }
    return @()
}
$stopFailed = $false
try {
    Invoke-AspireStopCleanup -ProjectPath $projectPath -CommandRunner $failingRunner | Out-Null
}
catch {
    $stopFailed = $true
}
Assert-True $stopFailed 'A failed Aspire stop must fail cleanup.'
Assert-Equal 1 $calls.Count 'Docker must not run after Aspire stop failure.'
Assert-Equal 'aspire' $calls[0].FilePath 'The failed command must be Aspire stop.'
Assert-Equal 'stop' $calls[0].Arguments[0] 'Aspire command must request stop.'
Assert-True ($calls[0].Arguments -contains '--apphost') 'Aspire stop must target the exact AppHost.'
Assert-True ($calls[0].Arguments -notcontains '--force') 'Aspire stop must not use --force.'
Assert-Equal ([IO.Path]::GetFullPath($projectPath)) $calls[0].Arguments[2] 'Aspire stop must use the resolved project path.'
$testsPassed++

$calls = [Collections.Generic.List[object]]::new()
$emptyRunner = {
    param($FilePath, $ArgumentList)
    $calls.Add([pscustomobject]@{ FilePath = $FilePath; Arguments = @($ArgumentList) })
    return @()
}
$emptyResult = Invoke-AspireStopCleanup -ProjectPath $projectPath -CommandRunner $emptyRunner
Assert-Equal 0 $emptyResult.RemovedContainerIds.Count 'No match must be a successful no-op.'
Assert-Equal 2 $calls.Count 'No match must run stop and list only.'
Assert-True (@($calls | Where-Object { $_.Arguments -contains 'rm' }).Count -eq 0) 'No match must not remove containers.'
$testsPassed++

$calls = [Collections.Generic.List[object]]::new()
$candidateRecords = @{
    ('a' * 64) = (New-ContainerRecord ('a' * 64) 'exited' $validLabels)
    ('b' * 64) = (New-ContainerRecord ('b' * 64) 'exited' @{$ownerKey = 'foreign'; $hashKey = $checkoutHash})
    ('c' * 64) = (New-ContainerRecord ('c' * 64) 'exited' @{})
    ('d' * 64) = (New-ContainerRecord ('d' * 64) 'running' $validLabels)
    ('e' * 64) = (New-ContainerRecord ('e' * 64) 'exited' @{$ownerKey = $ownerValue; $hashKey = ('0' * 64)})
}
$mockRunner = {
    param($FilePath, $ArgumentList)
    $arguments = @($ArgumentList)
    $calls.Add([pscustomobject]@{ FilePath = $FilePath; Arguments = $arguments })
    if ($FilePath -eq 'aspire') {
        return @()
    }
    if ($arguments[0] -eq 'ps') {
        return @($candidateRecords.Keys)
    }
    if ($arguments[0] -eq 'inspect') {
        return @($candidateRecords[$arguments[-1]] | ConvertTo-Json -Compress -Depth 8)
    }
    if ($arguments[0] -eq 'rm') {
        return @()
    }
    throw "Unexpected command: $FilePath $($arguments -join ' ')"
}
$result = Invoke-AspireStopCleanup -ProjectPath $projectPath -CommandRunner $mockRunner
Assert-Equal 1 $result.RemovedContainerIds.Count 'Cleanup must select only one eligible container.'
Assert-Equal ('a' * 64) $result.RemovedContainerIds[0] 'Cleanup must select exact checkout owner only.'
$removeCall = @($calls | Where-Object { $_.Arguments[0] -eq 'rm' })
Assert-Equal 1 $removeCall.Count 'Cleanup must issue one narrow Docker remove command.'
Assert-Equal 2 $removeCall[0].Arguments.Count 'Remove may contain only the command and owned ID.'
Assert-Equal ('a' * 64) $removeCall[0].Arguments[1] 'Remove must target the exact inspected ID.'
$listCall = @($calls | Where-Object { $_.Arguments[0] -eq 'ps' })
Assert-True ($listCall[0].Arguments -contains '--no-trunc') 'Docker listing must return complete IDs.'
Assert-True ($listCall[0].Arguments -contains "label=$ownerKey=$ownerValue") 'Docker listing must filter exact owner label.'
Assert-True ($listCall[0].Arguments -contains "label=$hashKey=$checkoutHash") 'Docker listing must filter exact checkout hash label.'
Assert-True (@($calls | Where-Object { $_.Arguments[0] -eq 'prune' }).Count -eq 0) 'Cleanup must not prune Docker resources.'
Assert-True (@($calls | Where-Object { $_.Arguments -contains '-v' }).Count -eq 0) 'Cleanup must not remove volumes.'
$testsPassed++

Write-Output "stop-aspire mocked checks: $testsPassed passed, 0 failed"
