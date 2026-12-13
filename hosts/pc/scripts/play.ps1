# Builds the PC host and runs a native game against this repository.
#   play.ps1 -List                       the games that can run
#   play.ps1 -Game ID [-Scale N] [-Seed N] [-Dev]
#   play.ps1 -Reload                     tells a running -Dev window to load changed files
# -DeviceProfile picks a file in hosts/pc/profiles; -FrameDelayMs slows each frame
# like the device. Any other flag goes to the host as it is, for example
#   play.ps1 -Game ID --headless --frames DIR --script confirm
param(
    [string]$Game,
    [int]$Scale,
    [string]$Seed,
    [switch]$Dev,
    [switch]$List,
    [switch]$Reload,
    [string]$DeviceProfile,
    [int]$FrameDelayMs = -1,
    [Parameter(ValueFromRemainingArguments = $true)][string[]]$HostArgs
)
$ErrorActionPreference = "Stop"
$HostDir = Split-Path $PSScriptRoot -Parent
$Repo = Split-Path (Split-Path $HostDir -Parent) -Parent

if ($Reload) {
    $out = Join-Path $HostDir "out"
    New-Item -ItemType Directory -Force $out | Out-Null
    Set-Content -Path (Join-Path $out "reload") -Value (Get-Date -Format o) -Encoding ascii
    Write-Host "Reload requested."
    exit 0
}

# Cargo and the host write progress to stderr; their exit codes say how they went.
$ErrorActionPreference = "Continue"
cargo build --locked --release --manifest-path (Join-Path $HostDir "Cargo.toml")
if ($LASTEXITCODE -ne 0) { throw "the build failed with exit $LASTEXITCODE" }

$run = @("--root", $Repo)
if ($List) { $run += "--list" }
if ($Game) { $run += "--game", $Game }
if ($Scale) { $run += "--scale", $Scale }
if ($Seed) { $run += "--seed", $Seed }
if ($Dev) { $run += "--dev" }
if ($DeviceProfile) { $run += "--profile", $DeviceProfile }
if ($FrameDelayMs -ge 0) { $run += "--frame-delay-ms", $FrameDelayMs }
if ($HostArgs) { $run += $HostArgs }

& (Join-Path $HostDir "target/release/pc-host.exe") @run
exit $LASTEXITCODE
