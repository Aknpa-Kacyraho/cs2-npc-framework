# Architecture checks for the shipped modules and examples.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/check-architecture.ps1
#
# Checks:
#   1. each module artefact has no foreign module symbols (build.js does this too,
#      but this runs against what is on disk, not what a build would produce)
#   2. every example's build.ps1 only references the modules it claims to use
#   3. artefact sizes stay in a sane range
#   4. no example references a Core it does not bundle
#
# ASCII only.

param(
    [string]$Root = (Split-Path -Parent (Split-Path -Parent $PSCommandPath))
)

$ErrorActionPreference = "Stop"

$errors = 0
$warnings = 0

function Fail([string]$msg) { Write-Host ("ERROR   " + $msg); $script:errors++ }
function Warn([string]$msg) { Write-Host ("WARN    " + $msg); $script:warnings++ }
function Ok([string]$msg) { Write-Host ("ok      " + $msg) }

# ---------------------------------------------------------------- modules

$foreign = @{
    "npc_core.vjs"    = @("weaponRegisterEffect", "hudRegisterLayout")
    "weapon_core.vjs" = @("npcSetup", "hudRegisterLayout")
    "hud_core.vjs"    = @("npcSetup", "weaponRegisterEffect")
}

$expectedSize = @{
    "npc_core.vjs"    = @(30000, 60000)
    "weapon_core.vjs" = @(6000, 15000)
    "hud_core.vjs"    = @(12000, 30000)
}

Write-Host "== modules =="
foreach ($name in $foreign.Keys) {
    $path = Join-Path $Root ("dist\" + $name)
    if (-not (Test-Path $path)) { Fail ("missing dist/" + $name); continue }

    $text = [IO.File]::ReadAllText($path, [Text.Encoding]::UTF8)
    $size = (Get-Item $path).Length

    $bad = @()
    foreach ($sym in $foreign[$name]) {
        if ($text.Contains($sym)) { $bad += $sym }
    }
    if ($bad.Count -gt 0) {
        Fail ($name + " references another module: " + ($bad -join ", "))
    } else {
        Ok ($name + " (" + [Math]::Round($size / 1024) + " KB, no foreign symbols)")
    }

    if ($expectedSize.ContainsKey($name)) {
        $range = $expectedSize[$name]
        if ($size -lt $range[0] -or $size -gt $range[1]) {
            Warn ($name + " size " + $size + " outside " + $range[0] + ".." + $range[1])
        }
    }

    if ($text.Contains("Instance.SetThink") -and $name -ne "npc_core.vjs") {
        Fail ($name + " calls Instance.SetThink (only the NPC scheduler may)")
    }
}

# ---------------------------------------------------------------- examples

Write-Host ""
Write-Host "== examples =="

$examplesDir = Join-Path $Root "examples"
foreach ($ex in (Get-ChildItem $examplesDir -Directory | Sort-Object Name)) {
    $build = Join-Path $ex.FullName "build.ps1"
    if (-not (Test-Path $build)) {
        Warn ($ex.Name + " has no build.ps1")
        continue
    }

    $text = [IO.File]::ReadAllText($build, [Text.Encoding]::UTF8)

    $usesNpc = $text -match 'npc_core\.vjs'
    $usesWeapon = $text -match 'weapon_core\.vjs'
    $usesHud = $text -match 'hud_core\.vjs'

    $claimed = @()
    if ($usesNpc) { $claimed += "npc" }
    if ($usesWeapon) { $claimed += "weapon" }
    if ($usesHud) { $claimed += "hud" }

    if ($claimed.Count -eq 0) {
        Warn ($ex.Name + " copies no Core artefact")
        continue
    }

    # Check what the built artefact actually contains, not how build.ps1 is
    # written. Variable names differ per example and grep on them is fragile.
    $buildDir = Join-Path $ex.FullName "addon\scripts\vscripts\build"
    if (-not (Test-Path $buildDir)) {
        Warn ($ex.Name + " has no built artefact (run its build.ps1)")
        continue
    }

    $artefacts = @(Get-ChildItem $buildDir -Filter "*.vjs_c" -File)
    if ($artefacts.Count -eq 0) {
        Warn ($ex.Name + " artefact folder is empty")
        continue
    }

    $actual = @()
    foreach ($a in $artefacts) {
        $bytes = [IO.File]::ReadAllBytes($a.FullName)
        $s = [Text.Encoding]::ASCII.GetString($bytes)

        if ($s -match 'npcSetup' -and ($actual -notcontains "npc")) { $actual += "npc" }
        if ($s -match 'weaponRegisterEffect' -and ($actual -notcontains "weapon")) { $actual += "weapon" }
        if ($s -match 'hudRegisterLayout' -and ($actual -notcontains "hud")) { $actual += "hud" }


    }

    # Instance.SetThink inside the artefact is legitimate: the NPC scheduler owns
    # it. What must not happen is the Mod layer calling it. Check src/*.vjs only.
    $modSources = @(Get-ChildItem (Join-Path $ex.FullName "src") -Filter "*.vjs" -File -ErrorAction SilentlyContinue)
    foreach ($src in $modSources) {
        $srcText = [IO.File]::ReadAllText($src.FullName, [Text.Encoding]::UTF8)
        if (-not ($actual -contains "npc")) { continue }

        # ignore comments: several examples mention SetThink in the header to say
        # "do not use this"
        $codeLines = @($srcText -split "`n" | Where-Object {
            $_ -match 'Instance\.SetThink' -and $_ -notmatch '^\s*//'
        })

        if ($codeLines.Count -gt 0) {
            Fail ($ex.Name + " / " + $src.Name + " calls Instance.SetThink while bundling npc_core (use npcOnTick)")
        }
    }

    $missing = @()
    foreach ($m in $actual) {
        if ($claimed -notcontains $m) { $missing += $m }
    }

    if ($missing.Count -gt 0) {
        Fail ($ex.Name + " artefact contains undeclared module(s): " + ($missing -join ", "))
    } else {
        Ok ($ex.Name + " artefact modules: " + ($actual -join ", ") + " (declared: " + ($claimed -join ", ") + ")")
    }
}

# ---------------------------------------------------------------- report

Write-Host ""
Write-Host ("errors: $errors, warnings: $warnings")
if ($errors -gt 0) { exit 1 }
exit 0
