[CmdletBinding()]
param(
    [string]$ApiPorts = '47050,47051,47052,47053,47057,47058,47059,47060,47061,47062,47063,47064,47065',

    [ValidateRange(1, 30)]
    [int]$TimeoutSeconds = 5,

    [ValidateRange(1, 65535)]
    [int]$PortalUiPort = 47054,

    [ValidateRange(1, 65535)]
    [int]$McpPort = 47056
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$parsedApiPorts = @()

foreach ($portText in ($ApiPorts -split ',')) {
    $parsedPort = 0

    if (-not [int]::TryParse($portText.Trim(), [ref]$parsedPort) -or $parsedPort -lt 1 -or $parsedPort -gt 65535) {
        throw 'ApiPorts must contain exactly 13 comma-separated ports from 1 to 65535.'
    }

    $parsedApiPorts += $parsedPort
}

if ($parsedApiPorts.Count -ne 13 -or @($parsedApiPorts | Sort-Object -Unique).Count -ne 13) {
    throw 'ApiPorts must contain exactly 13 unique comma-separated local ports.'
}

$apiNames = @(
    'IdentityService',
    'UserManagementService',
    'NotificationService',
    'Portal API',
    'JobSchedulerService',
    'WalletService',
    'GeneralTestingService',
    'RiskGamesService',
    'BudgetTracker',
    'PersonalFoodAdvisor',
    'HealthCareService',
    'TravelCalendarService',
    'CarService'
)

function Test-LocalEndpoint {
    param(
        [Parameter(Mandatory)]
        [string]$Name,

        [Parameter(Mandatory)]
        [uri]$Uri,

        [Parameter(Mandatory)]
        [int]$TimeoutSeconds,

        [string]$ExpectedBodyPattern
    )

    $timer = [System.Diagnostics.Stopwatch]::StartNew()

    try {
        $response = Invoke-WebRequest -Uri $Uri -TimeoutSec $TimeoutSeconds -MaximumRedirection 0 -UseBasicParsing -ErrorAction Stop
        $statusCode = [int]$response.StatusCode

        if ($statusCode -ne 200) {
            return [pscustomobject]@{
                Name = $Name
                Status = 'FAIL'
                Uri = $Uri.AbsoluteUri
                Detail = "HTTP $statusCode"
                ElapsedMilliseconds = $timer.ElapsedMilliseconds
            }
        }

        if ($ExpectedBodyPattern -and $response.Content -notmatch $ExpectedBodyPattern) {
            return [pscustomobject]@{
                Name = $Name
                Status = 'FAIL'
                Uri = $Uri.AbsoluteUri
                Detail = 'HTTP 200, React root marker missing'
                ElapsedMilliseconds = $timer.ElapsedMilliseconds
            }
        }

        return [pscustomobject]@{
            Name = $Name
            Status = 'PASS'
            Uri = $Uri.AbsoluteUri
            Detail = "HTTP $statusCode"
            ElapsedMilliseconds = $timer.ElapsedMilliseconds
        }
    }
    catch {
        $statusCode = $null

        $responseProperty = $_.Exception.PSObject.Properties['Response']

        if ($responseProperty -and $responseProperty.Value) {
            try {
                $statusCode = [int]$responseProperty.Value.StatusCode
            }
            catch {
                $statusCode = $null
            }
        }

        $detail = if ($statusCode) {
            "HTTP $statusCode"
        }
        else {
            $_.Exception.Message -replace '\s+', ' '
        }

        if ($detail.Length -gt 120) {
            $detail = $detail.Substring(0, 117) + '...'
        }

        return [pscustomobject]@{
            Name = $Name
            Status = 'FAIL'
            Uri = $Uri.AbsoluteUri
            Detail = $detail
            ElapsedMilliseconds = $timer.ElapsedMilliseconds
        }
    }
    finally {
        $timer.Stop()
    }
}

$results = @()

for ($index = 0; $index -lt $apiNames.Count; $index++) {
    $apiUri = [uri]"http://127.0.0.1:$($parsedApiPorts[$index])/health/ready"
    $results += Test-LocalEndpoint -Name "$($apiNames[$index]) readiness" -Uri $apiUri -TimeoutSeconds $TimeoutSeconds
}

$portalUri = [uri]"http://127.0.0.1:$PortalUiPort/"
$results += Test-LocalEndpoint -Name 'Portal React UI' -Uri $portalUri -TimeoutSeconds $TimeoutSeconds -ExpectedBodyPattern '<div id="root"></div>'

$mcpUri = [uri]"http://127.0.0.1:$McpPort/health/ready"
$results += Test-LocalEndpoint -Name 'Portal MCP readiness' -Uri $mcpUri -TimeoutSeconds $TimeoutSeconds

foreach ($result in $results) {
    Write-Output ("{0} {1} ({2} ms): {3}" -f $result.Status, $result.Name, $result.ElapsedMilliseconds, $result.Uri)

    if ($result.Status -eq 'FAIL') {
        Write-Output ("  {0}" -f $result.Detail)
    }
}

$passedCount = @($results | Where-Object Status -eq 'PASS').Count
$failedCount = $results.Count - $passedCount
Write-Output "Aspire local checks: $passedCount/$($results.Count) passed; $failedCount failed."

if ($failedCount -gt 0) {
    exit 1
}

exit 0
