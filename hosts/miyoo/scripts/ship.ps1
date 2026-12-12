# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
# One command from a commit to a Miyoo app folder that is tested, stamped,
# staged and (only when asked) installed. It wraps build.ps1, which keeps
# working on its own exactly as before.
#
#   ship.ps1 -DryRun                        the plan and the preflight; builds nothing
#   ship.ps1                                HEAD (clean tree): tests, golden frames, sprite gate, package, stage
#   ship.ps1 -Ref origin/main -Label main   any commit, built in a worktree; your checkout is untouched
#   ship.ps1 -Ref pr/366 -Label gallery     a pull request's head
#   ship.ps1 ... -Install                   then look at the device (read only)
#   ship.ps1 ... -Install -Apply            then back up app and saves on the card and push
#
# Install needs the private RFD_Device_Deck checkout (miyoo/install-app.ps1) and
# the device address in MIYOO_HOST or a file named by MIYOO_HOST_FILE. The
# address is never printed or written. See docs/guides/miyoo-ship.md.
param(
    [string]$Ref = "HEAD",
    # Names the staged folder (miyoo-<label>-<sha8>) and the card backups.
    [string]$Label,
    [string]$Game = "chimera_scrapyard",
    # Builds and runs the sprite gate only; the stamp says tests were skipped.
    [switch]$SkipTests,
    # A dev package (hot reload). Never for a release.
    [switch]$Dev,
    [switch]$DryRun,
    [switch]$Install,
    [switch]$Apply,
    # With -Install -Apply: also remove app files the package no longer has.
    [switch]$Prune,
    # Build HEAD even with uncommitted changes; the stamp says dirty.
    [switch]$AllowDirty,
    [string]$ArchiveRoot = $(if ($env:RFD_MIYOO_ARCHIVE) { $env:RFD_MIYOO_ARCHIVE } else { Join-Path $HOME "Archive" }),
    [string]$DeviceDeck = $(if ($env:RFD_DEVICE_DECK) { $env:RFD_DEVICE_DECK } else { "C:\Github\RFD_Device_Deck" }),
    [string]$DeviceHost = $env:MIYOO_HOST,
    [string]$DeviceHostFile = $env:MIYOO_HOST_FILE
)
$ErrorActionPreference = "Stop"
$HostDir = Split-Path $PSScriptRoot -Parent
$Repo = Split-Path (Split-Path $HostDir -Parent) -Parent
$clock = [System.Diagnostics.Stopwatch]::StartNew()
$checklist = New-Object System.Collections.Generic.List[string]

function Step([string]$Text) { Write-Host ""; Write-Host ("== [{0,4}s] {1}" -f [int]$clock.Elapsed.TotalSeconds, $Text) }
function Done([string]$Text) { $checklist.Add("[x] $Text"); Write-Host "ok  $Text" }
function Skip([string]$Text) { $checklist.Add("[ ] $Text"); Write-Host "--  $Text" }
function RepoGit { $out = & git.exe -C $Repo @args; if ($LASTEXITCODE -ne 0) { throw "git $($args -join ' ') failed" }; $out }

if ($Apply -and -not $Install) { throw "-Apply only goes with -Install" }
if ($Prune -and -not $Apply) { throw "-Prune only goes with -Install -Apply" }
if ($Game -notmatch '^[a-z0-9_]+$') { throw "bad game id: $Game" }

# --- what to build ------------------------------------------------------------
Step "resolve $Ref"
if ($Ref -match '^pr/(\d+)$') {
    RepoGit fetch -q origin "pull/$($Matches[1])/head" | Out-Null
    $sha = (RepoGit rev-parse FETCH_HEAD).Trim()
} else {
    if ($Ref -match '^origin/') { RepoGit fetch -q origin | Out-Null }
    $sha = (RepoGit rev-parse --verify "$Ref^{commit}").Trim()
}
$short = $sha.Substring(0, 8)
$headSha = (RepoGit rev-parse HEAD).Trim()
# Untracked files count only where the package is built from: there they would
# ship under a clean sha.
$dirty = [bool](RepoGit status --porcelain --untracked-files=no) -or
    [bool](RepoGit ls-files --others --exclude-standard -- "games/$Game" engine hosts)
# Build in this checkout only for HEAD itself, or a ref that is HEAD while the
# tree is clean; otherwise the commit is built in a worktree, as committed.
$inPlace = ($sha -eq $headSha) -and (($Ref -eq "HEAD") -or -not $dirty)
$stampSha = if ($inPlace -and $dirty) { "$short-dirty" } else { $short }
if (-not $Label) { $Label = if ($Ref -match '^pr/(\d+)$') { "pr$($Matches[1])" } elseif ($Ref -eq "HEAD") { "head" } else { ($Ref -replace '^origin/', '') -replace '[^A-Za-z0-9._-]', '-' } }
if ($Label -notmatch '^[A-Za-z0-9._-]+$') { throw "label may hold only letters, digits, . _ -" }
$subject = (RepoGit log -1 --format=%s $sha) -join ""
Write-Host "commit: $sha ($subject)"
Done "commit resolved: $stampSha"

$stageDir = Join-Path $ArchiveRoot (Join-Path (Get-Date -Format "yyyy-MM-dd") "miyoo-$Label-$stampSha")
$installer = Join-Path $DeviceDeck "miyoo/install-app.ps1"

# --- preflight ----------------------------------------------------------------
Step "preflight"
# Windows PowerShell turns redirected native stderr into an error, which "Stop"
# would throw on: only the exit code says whether Docker is up.
$dockerUp = [bool](Get-Command docker -ErrorAction SilentlyContinue) -and
    (& { $ErrorActionPreference = "Continue"; docker info *> $null; $LASTEXITCODE -eq 0 })
Write-Host ("docker:      {0}" -f $(if ($dockerUp) { "running" } else { "NOT running (start Docker Desktop)" }))
Write-Host "build from:  $(if ($inPlace) { 'this checkout' } else { 'a worktree at that commit' })"
Write-Host "stage to:    $stageDir"
$hostKnown = [bool]$DeviceHost -or ([bool]$DeviceHostFile -and (Test-Path $DeviceHostFile))
if ($Install) {
    Write-Host ("installer:   {0}" -f $(if (Test-Path $installer) { $installer } else { "MISSING ($installer)" }))
    Write-Host ("device addr: {0}" -f $(if ($hostKnown) { "set (not shown)" } else { "MISSING (set MIYOO_HOST or MIYOO_HOST_FILE)" }))
}
$problems = @()
if ($inPlace -and $dirty -and -not $AllowDirty) { $problems += "the working tree has uncommitted changes (commit them, pass -Ref, or pass -AllowDirty)" }
if (-not $dockerUp) { $problems += "Docker is not running" }
if ($Install -and -not (Test-Path $installer)) { $problems += "no installer at $installer (set RFD_DEVICE_DECK)" }
if ($Install -and -not $hostKnown) { $problems += "no device address" }

if ($DryRun) {
    Step "plan (dry run: nothing built, staged or sent)"
    $buildArgs = @("-Package", "-PackageRoot", "out/ship", "-Game", $Game)
    if (-not $SkipTests) { $buildArgs = @("-Test") + $buildArgs }
    if ($Dev) { $buildArgs += "-Dev" }
    Write-Host "1. build.ps1 $($buildArgs -join ' ')   (sprite gate$(if (-not $SkipTests) { ', core + host tests, golden frames, ARM tests under qemu, clippy' }))"
    Write-Host "2. stamp build.txt and MANIFEST.md5 into the package"
    Write-Host "3. copy to $stageDir, with install.ps1 beside it"
    if ($Install) { Write-Host "4. install-app.ps1 $(if ($Apply) { '-Apply (back up app + saves, push, md5)' } else { '(look only)' })$(if ($Prune) { ' -Prune' })" }
    if ($problems) { Write-Host ""; $problems | ForEach-Object { Write-Host "problem: $_" }; exit 1 }
    Write-Host ""; Write-Host "preflight ok"
    exit 0
}
if ($problems) { throw ($problems -join "; ") }
Done "preflight"

# --- build --------------------------------------------------------------------
$tree = $Repo
$worktree = $null
try {
    if (-not $inPlace) {
        # One reused worktree, so cargo's target folders stay warm between ships.
        $worktree = Join-Path ([System.IO.Path]::GetTempPath()) "rfd-miyoo-ship"
        if (Test-Path (Join-Path $worktree ".git")) {
            & git.exe -C $worktree checkout -q --detach -f $sha
            if ($LASTEXITCODE -ne 0) { throw "checkout of $sha in $worktree failed" }
            & git.exe -C $worktree clean -q -fdx -e hosts/miyoo/target -e hosts/core/target -e hosts/miyoo/tools/rasterize/target
            if ($LASTEXITCODE -ne 0) { throw "clean of $worktree failed" }
        } else {
            RepoGit worktree prune | Out-Null
            RepoGit worktree add -q --detach $worktree $sha | Out-Null
        }
        $tree = $worktree
    }
    $build = Join-Path $tree "hosts/miyoo/scripts/build.ps1"
    $buildArgs = @{ Package = $true; PackageRoot = "out/ship"; Game = $Game }
    if (-not $SkipTests) { $buildArgs.Test = $true }
    if ($Dev) { $buildArgs.Dev = $true }
    Step "build.ps1 $(($buildArgs.Keys | Sort-Object | ForEach-Object { "-$_" }) -join ' ') (this is the long part)"
    $global:LASTEXITCODE = 0
    & $build @buildArgs
    if ($LASTEXITCODE -ne 0) { throw "build.ps1 failed with exit $LASTEXITCODE" }
    Done "sprite gate (every sprite approved)"
    if ($SkipTests) { Skip "tests SKIPPED (-SkipTests)" } else { Done "tests: core + host, golden frames, ARM under qemu, clippy" }
    Done "ARMv7 static binary built"

    $package = Join-Path $tree "hosts/miyoo/out/ship/RFDStudio"
    if (-not (Test-Path (Join-Path $package "launch.sh"))) { throw "build.ps1 made no package at $package" }

    # --- stamp ----------------------------------------------------------------
    Step "stamp"
    $tests = if ($SkipTests) { "skipped" } else { "passed" }
    $lines = @(
        "build $stampSha game $Game tests $tests dev $(if ($Dev) { 'yes' } else { 'no' })",
        "commit $sha",
        "ref $Ref",
        "subject $subject",
        "made $(Get-Date -Format 'yyyy-MM-ddTHH:mm:sszzz')"
    )
    [System.IO.File]::WriteAllText((Join-Path $package "build.txt"), (($lines -join "`n") + "`n"))
    $base = (Resolve-Path $package).ProviderPath.TrimEnd('\', '/')
    $sums = Get-ChildItem $package -Recurse -File | Where-Object Name -ne "MANIFEST.md5" | Sort-Object FullName | ForEach-Object {
        $rel = $_.FullName.Substring($base.Length + 1) -replace '\\', '/'
        "{0}  ./{1}" -f (Get-FileHash -Algorithm MD5 $_.FullName).Hash.ToLower(), $rel
    }
    # md5sum -c format: on the card, `cd /mnt/SDCARD/App/RFDStudio && md5sum -c MANIFEST.md5`.
    [System.IO.File]::WriteAllText((Join-Path $package "MANIFEST.md5"), (($sums -join "`n") + "`n"))
    Done "build.txt + MANIFEST.md5 ($($sums.Count) files)"

    # --- stage ----------------------------------------------------------------
    Step "stage"
    if (Test-Path $stageDir) { Remove-Item -Recurse -Force $stageDir }
    New-Item -ItemType Directory -Force $stageDir | Out-Null
    Copy-Item -Recurse $package (Join-Path $stageDir "RFDStudio")
    $wrapper = @"
# Installs miyoo-$Label-$stampSha on the Miyoo (made by ship.ps1). Without -Apply it only looks.
param([switch]`$Apply, [switch]`$Prune)
`$deck = if (`$env:RFD_DEVICE_DECK) { `$env:RFD_DEVICE_DECK } else { "$DeviceDeck" }
& (Join-Path `$deck "miyoo/install-app.ps1") -PackageDir (Join-Path `$PSScriptRoot "RFDStudio") -Label "$Label-$stampSha" -Apply:`$Apply -Prune:`$Prune
exit `$LASTEXITCODE
"@
    [System.IO.File]::WriteAllText((Join-Path $stageDir "install.ps1"), $wrapper)
    $size = (Get-ChildItem $stageDir -Recurse -File | Measure-Object Length -Sum).Sum
    Done ("staged {0:N1} MB at {1}" -f ($size / 1MB), $stageDir)
} finally {
    # The worktree is kept for the next ship (warm cache); nothing else to undo.
}

# --- install ------------------------------------------------------------------
if ($Install) {
    Step "install $(if ($Apply) { '(apply)' } else { '(look only)' })"
    $installArgs = @{ PackageDir = (Join-Path $stageDir "RFDStudio"); Label = "$Label-$stampSha" }
    if ($Apply) { $installArgs.Apply = $true }
    if ($Prune) { $installArgs.Prune = $true }
    if ($DeviceHost) { $installArgs.DeviceHost = $DeviceHost } elseif ($DeviceHostFile) { $installArgs.DeviceHostFile = $DeviceHostFile }
    $global:LASTEXITCODE = 0
    & $installer @installArgs
    if ($LASTEXITCODE -ne 0) { throw "install-app.ps1 failed with exit $LASTEXITCODE" }
    if ($Apply) { Done "installed on the device (backups on the card, md5-checked)" } else { Done "device looked at (nothing changed)" }
} else {
    Skip "not installed (add -Install to look, -Install -Apply to push; or run $stageDir\install.ps1)"
}

Write-Host ""
Write-Host ("== shipped {0} in {1}s" -f $stampSha, [int]$clock.Elapsed.TotalSeconds)
$checklist | ForEach-Object { Write-Host "   $_" }
