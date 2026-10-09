Describe "rebuild-and-deploy-all" {
    $scriptPath = Join-Path $PSScriptRoot "..\rebuild-and-deploy-all.ps1"
    $scriptContent = Get-Content -Raw $scriptPath

    It "waits for the Docker build before promoting image tags" {
        $buildDispatch = $scriptContent.IndexOf('Start-Workflow "docker-build-publish.yml"')
        $buildWait = $scriptContent.IndexOf('Wait-Run $buildRun.id')
        $promotionDispatch = $scriptContent.IndexOf('Start-Workflow "promote-image-tag.yml"')

        $buildDispatch | Should BeGreaterThan -1
        $buildWait | Should BeGreaterThan $buildDispatch
        $promotionDispatch | Should BeGreaterThan $buildWait
    }

    It "uses the run id returned by the Forgejo dispatch" {
        $scriptContent | Should Match 'return_run_info = \$true'
        $scriptContent | Should Match '/actions/runs/\$RunId'
        $scriptContent | Should Not Match 'gh'
    }

    It "performs no writes in dry run" {
        $scriptContent | Should Match 'if \(\$DryRun\) \{ return \$null \}'
    }
}
