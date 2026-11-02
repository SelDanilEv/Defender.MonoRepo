Describe "Portal token-efficient automation" {
    $repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
    $verifyPath = Join-Path $repoRoot "scripts\verify-portal.ps1"
    $deployPath = Join-Path $repoRoot "scripts\deploy-portal.ps1"
    $statusPath = Join-Path $repoRoot "scripts\portal-live-status.py"

    It "provides a compact verification wrapper" {
        (Test-Path $verifyPath) | Should Be $true
        $content = Get-Content -Raw $verifyPath
        $content | Should Match 'PORTAL_VERIFY'
        $content | Should Match 'Get-Content.+-Tail'
        $content | Should Match 'IncludeE2E'
        $content | Should Match 'TestPath'
    }

    It "keeps deployment preview-only unless Execute is explicit" {
        (Test-Path $deployPath) | Should Be $true
        $content = Get-Content -Raw $deployPath
        $content | Should Match '\[switch\]\$Execute'
        $content | Should Match '/actions/runs/'
        $content | Should Not Match 'return_run_info'
        $content | Should Not Match 'dispatches'
        $content | Should Match 'function Find-PushRun'
        $content | Should Match '\$_\.commit_sha -eq \$CommitSha -and \$_\.event -eq "push"'
        $content.IndexOf('Find-PushRun $headSha') | Should BeLessThan $content.IndexOf('Watch-Run $buildRun.id')
        $content | Should Match 'Assert-PortalChangeInPush'
        $content | Should Match 'portal-live-status\.py'
    }

    It "does not treat successful native stderr as a deployment failure" {
        $content = Get-Content -Raw $deployPath
        $content | Should Match 'function Invoke-SilentNative'
        $content | Should Match 'Invoke-SilentNative \{ & git push origin \$Ref \}'
        $content | Should Match '\$ErrorActionPreference = "Continue"'
    }

    It "talks to Forgejo instead of GitHub" {
        $content = Get-Content -Raw $deployPath
        $content | Should Match 'git\.home\.coded-by-danil\.dev'
        $content | Should Match 'danil/Defender\.MonoRepo'
        $content | Should Match 'Authorization = "token \$env:FORGEJO_TOKEN"'
        $content | Should Not Match 'gh'
        $content | Should Not Match 'SelDanilEv'
    }

    It "requires the Forgejo token only when executing" {
        $content = Get-Content -Raw $deployPath
        $content.IndexOf('if (-not $Execute)') | Should BeLessThan $content.IndexOf("`n    Require-ForgejoToken")
    }

    It "stops waiting only on terminal run statuses" {
        $content = Get-Content -Raw $deployPath
        $content | Should Match '\$terminalRunStatuses = @\("success", "failure", "cancelled", "skipped"\)'
        $content | Should Match 'Start-Sleep -Seconds 10'
        $content | Should Match 'url=\$\(\$run\.html_url\)'
    }

    It "promotes the versioned tag published by CI" {
        $content = Get-Content -Raw $deployPath
        $content | Should Match 'function Get-PublishedImageTag'
        $content | Should Match '\$imageTag = Get-PublishedImageTag \$buildRun'
        $content | Should Match '\$buildDate-\$\(\$BuildRun\.index_in_repo\)_\$version'
        $content | Should Match 'hub\.docker\.com/v2/repositories/defendersd/defender\.portal/tags'
    }

    It "publishes Portal tags as date-build_version" {
        $workflow = Get-Content -Raw (Join-Path $repoRoot '.github\workflows\docker-build-publish.yml')
        $workflow | Should Match 'portal_release_tag'
        $workflow | Should Match 'portal_version'
    }

    It "folds promotion into the push-triggered build workflow" {
        $workflow = Get-Content -Raw (Join-Path $repoRoot '.github\workflows\docker-build-publish.yml')
        $workflow | Should Match 'promote-portal:'
        $workflow | Should Match 'commit-promotion\.sh Defender\.Portal .* main skip-ci'
        $workflow | Should Match 'fromJSON\(needs\.check-changes\.outputs\.services\)'
        $workflow | Should Match 'run_e2e'
        $workflow | Should Match 'full_security_scan'
    }

    It "keeps live credentials out of command output" {
        (Test-Path $statusPath) | Should Be $true
        $content = Get-Content -Raw $statusPath
        $content | Should Match 'argo-cd\.config'
        $content | Should Not Match 'print\(.+password'
        $content | Should Match '20260712-200|expected-tag'
    }

    It "documents compact wrappers in agent instructions" {
        $rootAgents = Get-Content -Raw (Join-Path $repoRoot "AGENTS.md")
        $portalAgents = Get-Content -Raw (Join-Path $repoRoot "src\Defender.Portal\AGENTS.md")
        $rootAgents | Should Match 'verify-portal\.ps1'
        $rootAgents | Should Match 'deploy-portal\.ps1'
        $portalAgents | Should Match 'verify-portal\.ps1'
    }
}
