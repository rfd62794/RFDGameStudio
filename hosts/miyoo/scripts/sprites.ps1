# Rebuilds hosts/miyoo/sprites/*.png and layout.json from the studio's paper
# doll and sprites/mapping.json. Needs Node (with ts/node_modules) and Docker.
# -Check builds into a temporary folder and fails if anything differs from the
# committed files.
param([switch]$Check)
$ErrorActionPreference = "Stop"
$HostDir = Split-Path $PSScriptRoot -Parent
$Repo = Split-Path (Split-Path $HostDir -Parent) -Parent
$Image = "rfdstudio-miyoo-build"
$Work = Join-Path $HostDir "out/sprite-work"
$Target = Join-Path $HostDir "sprites"
if ($Check) { $Target = Join-Path $HostDir "out/sprite-check" }

function Invoke-Checked([scriptblock]$Command) {
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "command failed with exit $LASTEXITCODE" }
}

if (Test-Path $Work) { Remove-Item -Recurse -Force $Work }
New-Item -ItemType Directory -Force $Work, $Target | Out-Null
Push-Location (Join-Path $Repo "ts")
try { Invoke-Checked { npx --no-install vite-node tools/miyoo-sprites.tsx -- "$Work" } }
finally { Pop-Location }

Invoke-Checked { docker build -q -t $Image $HostDir }
$relative = if ($Check) { "out/sprite-check" } else { "sprites" }
Invoke-Checked {
    docker run --rm -v "${Repo}:/repo" -v "rfdstudio-miyoo-cargo:/usr/local/cargo/registry" `
        -w /repo/hosts/miyoo/tools/rasterize $Image `
        cargo run --locked --release -- /repo/hosts/miyoo/out/sprite-work "/repo/hosts/miyoo/$relative"
}

if ($Check) {
    $committed = Join-Path $HostDir "sprites"
    $names = @(Get-ChildItem $committed -File | Where-Object { $_.Name -notin "mapping.json", "README.md" } |
        ForEach-Object Name | Sort-Object)
    $built = @(Get-ChildItem $Target -File | ForEach-Object Name | Sort-Object)
    if (($names -join "|") -ne ($built -join "|")) { throw "the set of sprite files differs from the committed one" }
    foreach ($name in $names) {
        $a = (Get-FileHash -Algorithm SHA256 (Join-Path $committed $name)).Hash
        $b = (Get-FileHash -Algorithm SHA256 (Join-Path $Target $name)).Hash
        if ($a -ne $b) { throw "$name differs from the committed file" }
    }
    Write-Host "sprites match the committed files ($($names.Count))"
}
