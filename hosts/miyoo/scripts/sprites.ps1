# Rebuilds hosts/miyoo/sprites/*.png, layout.json and the battle sprite tree
# from the code-drawn art in ts/tools/miyoo-art/. Needs Node (with
# ts/node_modules) and Docker.
# -Check builds into a temporary folder and fails if anything differs from the
# committed files.
param([switch]$Check)
$ErrorActionPreference = "Stop"
$HostDir = Split-Path $PSScriptRoot -Parent
$Repo = Split-Path (Split-Path $HostDir -Parent) -Parent
$Image = "rfdstudio-miyoo-build"
$Work = Join-Path $HostDir "out/sprite-work"
$BattleWork = Join-Path $HostDir "out/battle-sprite-work"
$Target = Join-Path $HostDir "sprites"
if ($Check) { $Target = Join-Path $HostDir "out/sprite-check" }

function Invoke-Checked([scriptblock]$Command) {
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "command failed with exit $LASTEXITCODE" }
}

# The files this script owns: those beside layout.json and the battle tree. The
# named backdrop folders (title, story_*) come from other scripts.
function SpriteNames([string]$Root) {
    @(Get-ChildItem $Root -Recurse -File |
        Where-Object { $_.Name -notin "approved.json", "README.md" } |
        ForEach-Object { $_.FullName.Substring($Root.Length + 1).Replace('\', '/') } |
        Where-Object { $_ -notmatch '/' -or $_.StartsWith('battle/') } |
        Sort-Object)
}

if (Test-Path $Work) { Remove-Item -Recurse -Force $Work }
if (Test-Path $BattleWork) { Remove-Item -Recurse -Force $BattleWork }
if ($Check -and (Test-Path $Target)) { Remove-Item -Recurse -Force $Target }
New-Item -ItemType Directory -Force $Work, $Target | Out-Null
Push-Location (Join-Path $Repo "ts")
try {
    Invoke-Checked { npx --no-install vite-node tools/miyoo-sprites.ts -- "$Work" }
    Invoke-Checked { npx --no-install vite-node tools/miyoo-battle-sprites.ts -- "$BattleWork" }
}
finally { Pop-Location }

Invoke-Checked { docker build -q -t $Image $HostDir }
$relative = if ($Check) { "out/sprite-check" } else { "sprites" }
Invoke-Checked {
    docker run --rm -v "${Repo}:/repo" -v "rfdstudio-miyoo-cargo:/usr/local/cargo/registry" `
        -w /repo/hosts/miyoo/tools/rasterize $Image `
        cargo run --locked --release -- /repo/hosts/miyoo/out/sprite-work "/repo/hosts/miyoo/$relative"
}
foreach ($size in "s55", "s75", "s100") {
    Invoke-Checked {
        docker run --rm -v "${Repo}:/repo" -v "rfdstudio-miyoo-cargo:/usr/local/cargo/registry" `
            -w /repo/hosts/miyoo/tools/rasterize $Image `
            cargo run --locked --release -- "/repo/hosts/miyoo/out/battle-sprite-work/$size" "/repo/hosts/miyoo/$relative/battle/$size"
    }
}
Invoke-Checked {
    docker run --rm -v "${Repo}:/repo" -v "rfdstudio-miyoo-cargo:/usr/local/cargo/registry" `
        -w /repo/hosts/miyoo/tools/rasterize $Image `
        cargo run --locked --release -- /repo/hosts/miyoo/out/battle-sprite-work/scene "/repo/hosts/miyoo/$relative/battle/scene"
}
Copy-Item (Join-Path $BattleWork "used.json") (Join-Path $Target "battle/used.json")

if ($Check) {
    $committed = Join-Path $HostDir "sprites"
    $names = SpriteNames $committed
    $built = SpriteNames $Target
    if (($names -join "|") -ne ($built -join "|")) {
        $missing = @($names | Where-Object { $_ -notin $built })
        $extra = @($built | Where-Object { $_ -notin $names })
        throw "the set of sprite files differs from the committed one; missing: $($missing -join ', '); extra: $($extra -join ', ')"
    }
    foreach ($name in $names) {
        $a = (Get-FileHash -Algorithm SHA256 (Join-Path $committed ($name -replace '/', '\'))).Hash
        $b = (Get-FileHash -Algorithm SHA256 (Join-Path $Target ($name -replace '/', '\'))).Hash
        if ($a -ne $b) { throw "$name differs from the committed file" }
    }
    Write-Host "sprites match the committed files ($($names.Count))"
}
