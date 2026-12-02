# Check that every example's vmap points at a script the addon actually ships.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/check-examples.ps1
#
# Why this exists: examples/basic_npc once built npcbasic.vjs_c while its vmap
# asked for npc_bootstrap.vjs. Everything "passed" - build ok, addon packed,
# docs quoted data - but the script never loaded. This checker closes that gap.
#
# Layers:
#   Source   vmap cs_script reference is a well formed build path
#   Build    the referenced .vjs_c exists in the example's addon
#   Package  the addon also contains the compiled map (maps/*.vpk)
#   Runtime  NOT checked here. Passing this script never means "verified in game".
#
# ASCII only (PowerShell 5.1 reads scripts as ANSI).

param(
    [string]$Root = (Split-Path -Parent (Split-Path -Parent $PSCommandPath))
)

$ErrorActionPreference = "Stop"

$examplesDir = Join-Path $Root "examples"
if (-not (Test-Path $examplesDir)) { throw "missing examples dir: $examplesDir" }

$errors = 0
$warnings = 0
$checked = 0

function Fail([string]$msg) {
    Write-Host ("ERROR   " + $msg)
    $script:errors++
}

function Warn([string]$msg) {
    Write-Host ("WARN    " + $msg)
    $script:warnings++
}

# Pull every scripts/vscripts/build/<name>.vjs reference out of a binary vmap.
# The file is KV3; scanning printable ASCII is enough because the path appears
# as a plain attribute string.
function Get-VmapScriptRefs([string]$path) {
    $bytes = [IO.File]::ReadAllBytes($path)
    $ascii = [Text.Encoding]::ASCII.GetString($bytes)
    $found = @()
    foreach ($m in [regex]::Matches($ascii, 'scripts/vscripts/build/[A-Za-z0-9_\-]+\.vjs')) {
        if ($found -notcontains $m.Value) { $found += $m.Value }
    }
    return $found
}

Write-Host "checking examples under $examplesDir"
Write-Host ""

foreach ($example in (Get-ChildItem $examplesDir -Directory | Sort-Object Name)) {
    $name = $example.Name
    $vmapDir = Join-Path $example.FullName "maps"
    if (-not (Test-Path $vmapDir)) {
        Warn ("$name has no maps/ directory")
        continue
    }

    $vmaps = @(Get-ChildItem $vmapDir -Filter "*.vmap" -File)
    if ($vmaps.Count -eq 0) {
        Warn ("$name has no .vmap")
        continue
    }

    $addonDir = Join-Path $example.FullName "addon"
    $hasAddon = Test-Path $addonDir

    foreach ($vmap in $vmaps) {
        $refs = @(Get-VmapScriptRefs $vmap.FullName)
        if ($refs.Count -eq 0) {
            Fail ($name + "/" + $vmap.Name + ": no cs_script reference found in vmap")
            continue
        }

        $checked++

        foreach ($ref in $refs) {
            $compiledRel = $ref + "_c"

            if (-not $hasAddon) {
                Fail ("${name}: missing addon/ (run the example build first)")
                break
            }

            $compiledAbs = Join-Path $addonDir ($compiledRel -replace '/', '\')
            if (-not (Test-Path $compiledAbs)) {
                Fail ("${name}: vmap references $ref but addon lacks " + $compiledRel)
                continue
            }

            $size = (Get-Item $compiledAbs).Length
            if ($size -lt 1024) {
                Fail ("${name}: " + $compiledRel + " is only " + $size + " bytes")
            } else {
                Write-Host ("ok      $name  $ref  (" + [Math]::Round($size / 1024) + " KB)")
            }
        }
    }

    # Package layer: the addon must carry the compiled spawn group, or the game
    # has nothing to load even with the script in place.
    if ($hasAddon) {
        $addonMaps = Join-Path $addonDir "maps"
        $vpkCount = 0
        if (Test-Path $addonMaps) {
            $vpkCount = @(Get-ChildItem $addonMaps -Filter "*.vpk" -File).Count
        }
        if ($vpkCount -eq 0) {
            Fail ("${name}: addon/maps has no .vpk (spawn group not packed)")
        }
    }
}

Write-Host ""
Write-Host ("examples checked: $checked, errors: $errors, warnings: $warnings")

if ($errors -gt 0) {
    Write-Host ""
    Write-Host "NOTE: this only proves the vmap points at a file the addon ships."
    Write-Host "      It does NOT prove the game loaded the script."
    exit 1
}

Write-Host "all referenced scripts are present in their addons"
exit 0
