# Builds the host in Docker. -Test runs the PC-side headless tests, the tests of
# the frame copy as built for the device's CPU (under an emulator) and clippy;
# -Package also assembles the device app folder in hosts/miyoo/out/App/. It
# first refuses any sprite that sprites/approved.json does not list as it is.
# -UpdateGolden rewrites tests/golden/step-*.png from the PC headless run;
# look at every changed image before committing it.
param(
    [switch]$Test,
    [switch]$Package,
    [switch]$UpdateGolden,
    # With -Package: the app starts in --dev mode and takes up copied files when
    # the reload file changes. Never for a release.
    [switch]$Dev,
    # Where -Package puts the app folder, relative to hosts/miyoo.
    [string]$PackageRoot = "out/App",
    [string]$Game = "chimera_scrapyard"
)
$ErrorActionPreference = "Stop"
$HostDir = Split-Path $PSScriptRoot -Parent
$Repo = Split-Path (Split-Path $HostDir -Parent) -Parent
$Image = "rfdstudio-miyoo-build"

function Invoke-Checked([scriptblock]$Command) {
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "command failed with exit $LASTEXITCODE" }
}

Invoke-Checked { docker build -t $Image $HostDir }
$mounts = @("run", "--rm", "-v", "${Repo}:/repo",
            "-v", "rfdstudio-miyoo-cargo:/usr/local/cargo/registry")
$run = $mounts + $Image

# Nothing is built for the device from art that has not had its visual check.
if ($Package) {
    Invoke-Checked { docker @run cargo test --locked --test approval -- --ignored }
}
if ($UpdateGolden) {
    $update = $mounts + @("-e", "UPDATE_GOLDEN=1", $Image)
    Invoke-Checked { docker @update cargo test --locked --test golden }
}
if ($Test) {
    # The runtime shared with the other native hosts, then this host.
    $core = $mounts + @("-w", "/repo/hosts/core", $Image)
    Invoke-Checked { docker @core cargo test --locked }
    Invoke-Checked { docker @run cargo test --locked }
    # The vector copy exists only for the device's CPU.
    Invoke-Checked {
        docker @core cargo test --locked --release --target armv7-unknown-linux-gnueabihf --lib '--' turn:: present::
    }
    Invoke-Checked { docker @core cargo clippy --locked --all-targets -- -D warnings }
    Invoke-Checked { docker @core cargo clippy --locked --target armv7-unknown-linux-gnueabihf -- -D warnings }
    Invoke-Checked { docker @run cargo clippy --locked --all-targets -- -D warnings }
    Invoke-Checked { docker @run cargo clippy --locked --target armv7-unknown-linux-gnueabihf -- -D warnings }
}
Invoke-Checked { docker @run cargo build --locked --release --target armv7-unknown-linux-gnueabihf }
Invoke-Checked { docker @run file target/armv7-unknown-linux-gnueabihf/release/miyoo-host }

if ($Package) {
    $Root = Join-Path $HostDir $PackageRoot
    $App = Join-Path $Root "RFDStudio"
    # Only the package is rebuilt.
    if (Test-Path $App) {
        Remove-Item -Recurse -Force $App
    }
    New-Item -ItemType Directory -Force "$App/content/games", "$App/content/screens" | Out-Null
    Copy-Item "$HostDir/package/App/RFDStudio/config.json" $App
    # launch.sh must reach the device with LF line endings.
    $launch = (Get-Content -Raw "$HostDir/package/App/RFDStudio/launch.sh") -replace "`r`n", "`n"
    # The app starts the game that was packaged.
    $launch = $launch -replace "--game chimera_wilds", "--game $Game"
    if ($Dev) { $launch = $launch -replace "--harness harness.txt", "--harness harness.txt --dev" }
    [System.IO.File]::WriteAllText((Join-Path $App "launch.sh"), $launch)
    Copy-Item "$HostDir/target/armv7-unknown-linux-gnueabihf/release/miyoo-host" $App
    # Game and engine files are copied byte for byte, never edited.
    Copy-Item -Recurse "$Repo/games/$Game" "$App/content/games/$Game"
    Get-ChildItem "$App/content/games" -Recurse -Directory -Filter "__pycache__" |
        Remove-Item -Recurse -Force
    # Only the Lua the host loads: caches beside it can hold paths from this PC.
    foreach ($part in "primitives", "systems") {
        New-Item -ItemType Directory -Force "$App/content/engine/$part" | Out-Null
        Copy-Item "$Repo/engine/$part/*.lua" "$App/content/engine/$part/"
    }
    # The host loads the framework's rng.lua first, for every game: all random
    # draws go through it and none through the VM's math.random.
    New-Item -ItemType Directory -Force "$App/content/engine/framework" | Out-Null
    Copy-Item "$Repo/engine/framework/rng.lua" "$App/content/engine/framework/"
    # A game with a save folder saves: the framework's own support files go
    # with it, which the host loads before its saved-shape files.
    if (Test-Path "$Repo/games/$Game/save") {
        Copy-Item "$Repo/engine/framework/json.lua", "$Repo/engine/framework/save.lua" "$App/content/engine/framework/"
    }
    Copy-Item "$HostDir/screens/$Game.lua" "$App/content/screens/"
    New-Item -ItemType Directory -Force "$App/content/sprites" | Out-Null
    Copy-Item "$HostDir/sprites/*.png", "$HostDir/sprites/layout.json" "$App/content/sprites/"
    # The named pictures a view's backdrop names, each in its own folder. The
    # battle tree is selective: only the scene and the stances used.json names.
    foreach ($folder in Get-ChildItem "$HostDir/sprites" -Directory | Where-Object { $_.Name -ne "battle" }) {
        New-Item -ItemType Directory -Force "$App/content/sprites/$($folder.Name)" | Out-Null
        Copy-Item "$($folder.FullName)/*.png" "$App/content/sprites/$($folder.Name)/"
    }
    $Battle = Join-Path "$HostDir/sprites" "battle"
    if (Test-Path $Battle) {
        $BattleOut = Join-Path "$App/content/sprites" "battle"
        New-Item -ItemType Directory -Force $BattleOut | Out-Null
        Copy-Item (Join-Path $Battle "used.json") $BattleOut
        Copy-Item -Recurse (Join-Path $Battle "scene") (Join-Path $BattleOut "scene")
        $used = Get-Content -Raw (Join-Path $Battle "used.json") | ConvertFrom-Json
        foreach ($size in "s65", "s75", "s100") {
            $stances = @($used.$size)
            if ($stances.Count -eq 0) { continue }
            $sizeDir = Join-Path $Battle $size
            $sizeOut = Join-Path $BattleOut $size
            New-Item -ItemType Directory -Force $sizeOut | Out-Null
            Copy-Item (Join-Path $sizeDir "layout.json") $sizeOut
            $sizeLayout = Get-Content -Raw (Join-Path $sizeDir "layout.json") | ConvertFrom-Json
            $files = @()
            foreach ($stance in $stances) {
                $files += $sizeLayout.shadow.$stance.file
                foreach ($part in $sizeLayout.parts.PSObject.Properties) {
                    $layer = $part.Value.views.front.$stance
                    if ($null -ne $layer) { $files += $layer.file }
                }
            }
            foreach ($file in @($files | Sort-Object -Unique)) {
                Copy-Item (Join-Path $sizeDir $file) $sizeOut
            }
        }
    }
    Write-Host "Packaged: $App"
}
