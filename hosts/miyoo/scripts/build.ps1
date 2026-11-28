# Builds the host in Docker. -Test runs the PC-side headless tests;
# -Package also assembles the Onion app folder in hosts/miyoo/out/.
param(
    [switch]$Test,
    [switch]$Package,
    [string]$Game = "chimera_wilds"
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
$run = @("run", "--rm", "-v", "${Repo}:/repo",
         "-v", "rfdstudio-miyoo-cargo:/usr/local/cargo/registry", $Image)

if ($Test) {
    Invoke-Checked { docker @run cargo test }
}
Invoke-Checked { docker @run cargo build --release --target armv7-unknown-linux-gnueabihf }
Invoke-Checked { docker @run file target/armv7-unknown-linux-gnueabihf/release/miyoo-host }

if ($Package) {
    $App = Join-Path $HostDir "out/App/RFDStudio"
    if (Test-Path (Join-Path $HostDir "out")) {
        Remove-Item -Recurse -Force (Join-Path $HostDir "out")
    }
    New-Item -ItemType Directory -Force "$App/content/games", "$App/content/screens" | Out-Null
    Copy-Item "$HostDir/package/App/RFDStudio/config.json" $App
    # launch.sh must reach the device with LF line endings.
    $launch = (Get-Content -Raw "$HostDir/package/App/RFDStudio/launch.sh") -replace "`r`n", "`n"
    [System.IO.File]::WriteAllText((Join-Path $App "launch.sh"), $launch)
    Copy-Item "$HostDir/target/armv7-unknown-linux-gnueabihf/release/miyoo-host" $App
    # Game and engine files are copied byte for byte, never edited.
    Copy-Item -Recurse "$Repo/games/$Game" "$App/content/games/$Game"
    Copy-Item -Recurse "$Repo/engine" "$App/content/engine"
    Copy-Item "$HostDir/screens/$Game.lua" "$App/content/screens/"
    Write-Host "Packaged: $App"
}
