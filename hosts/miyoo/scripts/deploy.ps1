# Copies the packaged app to the device with the OpenSSH scp client (SFTP
# protocol; Onion ships sftp-server). Host and user come from arguments or from
# MIYOO_HOST / MIYOO_USER. The password is typed at the scp prompt and is never
# passed, stored or logged. -Log fetches the run log instead.
param(
    [string]$DeviceHost = $env:MIYOO_HOST,
    [string]$User = $env:MIYOO_USER,
    [switch]$Log
)
$ErrorActionPreference = "Stop"
if (-not $DeviceHost) { throw "pass -DeviceHost or set MIYOO_HOST" }
if (-not $User) { throw "pass -User or set MIYOO_USER" }
$HostDir = Split-Path $PSScriptRoot -Parent
$Target = "${User}@${DeviceHost}"

if ($Log) {
    scp "${Target}:/mnt/SDCARD/App/RFDStudio/run.log" (Join-Path $HostDir "out/run.log")
    if ($LASTEXITCODE -ne 0) { throw "scp failed with exit $LASTEXITCODE" }
    Get-Content (Join-Path $HostDir "out/run.log")
    return
}

$App = Join-Path $HostDir "out/App/RFDStudio"
if (-not (Test-Path (Join-Path $App "miyoo-host"))) { throw "run build.ps1 -Package first" }
scp -r $App "${Target}:/mnt/SDCARD/App/"
if ($LASTEXITCODE -ne 0) { throw "scp failed with exit $LASTEXITCODE" }
Write-Host "Copied. On the device open Apps and pick RFD Studio."
