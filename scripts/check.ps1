<#
.SYNOPSIS
RFDGameStudio local checks (replaces the GitHub Actions CI).

.DESCRIPTION
Runs what CI used to run, and exits non-zero at the first failing stage:
  1. uv sync --frozen, then generate ts/src/games/game-metadata.json (either stage)
  2. Python tests (slow and e2e excluded), retrying known-flaky tests twice
  3. TypeScript: tsc --noEmit, then vitest, retrying known-flaky tests twice
The pre-push hook picks the stages per push via scripts/hook_scope.py
(-SkipPython / -SkipTypeScript).

CORE RULE: feature-branch uploads run ONLY the affected tests (-Affected, see
scripts/affected_tests.py and docs/AFFECTED_TESTS.md); the FULL suite runs for
pushes to main and for any merge verification (the default, or -Full /
-MergeCheck, which beat -Affected). Anything the selector cannot place, shared
engine, test config and dependency files all select FULL. Never less.

Called by .githooks/pre-push. Skip the hook once with: git push --no-verify

.EXAMPLE
  .\scripts\check.ps1
  .\scripts\check.ps1 -SkipTypeScript
#>

param (
    [switch]$SkipPython,
    [switch]$SkipTypeScript,
    [switch]$Affected,
    [string]$AffectedHead = "HEAD",
    [string]$AffectedBranch = "",
    [switch]$Full,
    [switch]$MergeCheck
)

$ErrorActionPreference = "Continue"
$RepoRoot = Split-Path $PSScriptRoot -Parent
Set-Location $RepoRoot

# When this script runs under a git hook (e.g. .githooks/pre-push), git exports
# GIT_DIR and friends into the environment. Any test or tool we spawn that calls
# `git` would then operate on the REAL repository instead of its own fixture —
# see docs/directives/Test_Git_Isolation_Directive.md. Strip every GIT_* var
# before pytest and vitest run.
Get-ChildItem Env:GIT_* | Remove-Item

function Invoke-Step([string]$Name, [scriptblock]$Command) {
    Write-Host ""
    Write-Host "== $Name ==" -ForegroundColor Cyan
    # $LASTEXITCODE is only written by native processes. A step that fails at the
    # PowerShell layer (a cmdlet or script-shim error) commits no exit code, and a
    # .ps1 shim can even re-export a stale 0 after the process inside it crashed —
    # so a missing code means failure, not success. Never `exit $null` either:
    # that exits 0. Collapse any failure without a real code to exit 1.
    $global:LASTEXITCODE = $null
    & $Command
    $stepOk = $?
    $rc = $LASTEXITCODE
    if (-not $stepOk -or $null -eq $rc -or $rc -ne 0) {
        if ($null -eq $rc -or $rc -eq 0) { $rc = 1 }
        Write-Host "FAILED: $Name (exit $rc)" -ForegroundColor Red
        exit $rc
    }
}

$started = Get-Date

# --- Affected-only selection (feature-branch pushes). Default stays FULL. ----
$PytestFiles = @()
$VitestFiles = @()
$SelectiveMode = $false
if ($Affected -and -not ($Full -or $MergeCheck -or $env:CHECK_FULL -eq "1")) {
    $selArgs = @("--json", "--head", $AffectedHead)
    # The pushed branch's name feeds own-base resolution (tracked ref, queue
    # `Base branch`); without it the selector derives it from --head when it can.
    if ($AffectedBranch) { $selArgs += @("--branch", $AffectedBranch) }
    $selJson = & uv run --no-sync python (Join-Path $PSScriptRoot "affected_tests.py") @selArgs
    $selRc = $LASTEXITCODE
    $sel = $null
    if ($selRc -eq 0) {
        try { $sel = ($selJson -join "`n") | ConvertFrom-Json } catch { $sel = $null }
    }
    # Fail closed (mirrors stage_decision in affected_tests.py): unparseable output, or a
    # selection with no pytest and no vitest file (e.g. cargo only), means FULL.
    if ($selRc -eq 0 -and $null -ne $sel -and $sel.mode -eq "selective" -and (@($sel.pytest).Count + @($sel.vitest).Count) -gt 0) {
        $SelectiveMode = $true
        $PytestFiles = @($sel.pytest)
        $VitestFiles = @($sel.vitest)
        Write-Host "affected-only: $($PytestFiles.Count) pytest file(s), $($VitestFiles.Count) vitest file(s)" -ForegroundColor Yellow
        # Selector decides the stages (it may place a ts file under a python test).
        $SkipPython = ($PytestFiles.Count -eq 0)
        $SkipTypeScript = ($VitestFiles.Count -eq 0)
    } elseif ($selRc -eq 20) {
        Write-Host "affected-only: nothing to test (docs-only)" -ForegroundColor Yellow
        exit 0
    } else {
        # 10 = selector says FULL; anything else (error) also means FULL: run more, never less.
        Write-Host "affected-only: selector exit $selRc -> running the FULL suite" -ForegroundColor Yellow
    }
}

# Prep runs for either stage: TS tests read the generated game-metadata.json.
if (-not ($SkipPython -and $SkipTypeScript)) {
    Invoke-Step "Sync Python environment" { uv sync --frozen }
    # The metadata generator loads ts/vite.config.ts, which needs ts/node_modules.
    # npm.cmd, not npm: the npm.ps1 shim can re-export a stale $LASTEXITCODE, so
    # Invoke-Step's gate only sees the truth when the last process was native.
    if (-not (Test-Path (Join-Path $RepoRoot "ts/node_modules"))) {
        Invoke-Step "Install TypeScript dependencies" {
            Push-Location (Join-Path $RepoRoot "ts")
            try { npm.cmd ci } finally { Pop-Location }
        }
    }
    Invoke-Step "Generate game metadata" { uv run --no-sync python -m studio_mcp.game_metadata }
}

if (-not $SkipPython) {
    # Headless SDL for the Python stage regardless of what the caller exported
    # (a real video/audio driver init is a native-crash risk on this machine).
    $env:SDL_VIDEODRIVER = "dummy"
    $env:SDL_AUDIODRIVER = "dummy"
    # Load the rerun plugin explicitly with autoload off, so this behaves the
    # same whether or not the machine sets PYTEST_DISABLE_PLUGIN_AUTOLOAD.
    $env:PYTEST_DISABLE_PLUGIN_AUTOLOAD = "1"
    if ($SelectiveMode) {
        Invoke-Step "Python tests (affected only; slow and e2e excluded)" {
            uv run --no-sync python -X faulthandler -m pytest -m "not e2e and not slow" -q -p pytest_rerunfailures --reruns 2 @PytestFiles
            # pytest exit 5 = selected files collected no runnable test (all e2e/slow):
            # that is "zero selected", so run the FULL Python suite instead of passing empty.
            if ($LASTEXITCODE -eq 5) {
                Write-Host "selected pytest files collected zero tests -> FULL Python suite" -ForegroundColor Yellow
                uv run --no-sync python -X faulthandler -m pytest -m "not e2e and not slow" -q -p pytest_rerunfailures --reruns 2
            }
        }
    } else {
        Invoke-Step "Python tests (slow and e2e excluded)" {
            uv run --no-sync python -X faulthandler -m pytest -m "not e2e and not slow" -q -p pytest_rerunfailures --reruns 2
        }
    }
}

if (-not $SkipTypeScript) {
    Push-Location (Join-Path $RepoRoot "ts")
    try {
        # test_shoal_y8_integration.ts rebuilds ts/dist-shoal (npm run build:shoal),
        # which races with the tests that read that build when files run in
        # parallel. Run everything else first, then that file on its own.
        # npx.cmd, not npx: PowerShell resolves bare `npx` to npx.ps1, which runs
        # node through Invoke-Expression and can end without a real exit code
        # when the process inside it crashes — the gate then reads a stale 0.
        Invoke-Step "TypeScript type check" { npx.cmd tsc --noEmit }
        $buildTest = "tests/test_shoal_y8_integration.ts"
        if ($SelectiveMode) {
            # Selector paths are repo-relative (ts/tests/x.ts); vitest runs inside ts/.
            $vt = @($VitestFiles | ForEach-Object { $_ -replace '^ts/', '' })
            $others = @($vt | Where-Object { $_ -ne $buildTest })
            if ($others.Count -gt 0) {
                Invoke-Step "TypeScript tests (affected only)" { npx.cmd vitest run --retry=2 --exclude $buildTest @others }
            }
            if ($vt -contains $buildTest) {
                Invoke-Step "TypeScript build test (runs alone)" { npx.cmd vitest run --retry=2 $buildTest }
            }
        } else {
            Invoke-Step "TypeScript tests" { npx.cmd vitest run --retry=2 --exclude $buildTest }
            Invoke-Step "TypeScript build test (runs alone)" { npx.cmd vitest run --retry=2 $buildTest }
        }
    } finally {
        Pop-Location
    }
}

$elapsed = [int]((Get-Date) - $started).TotalSeconds
Write-Host ""
Write-Host "All checks passed in ${elapsed}s." -ForegroundColor Green
exit 0
