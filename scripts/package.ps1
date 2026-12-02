# Package the example addon into a distributable zip.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/package.ps1
#
# Output: dist/basic_npc-v1.0.0.zip
#
# This is the "user path": download the zip, drop the folder into
# content/csgo_addons/, done. The git repo keeps only sources.

param(
    [string]$Version = "1.4.1"
)

$ErrorActionPreference = "Stop"

$repo = Split-Path -Parent $PSScriptRoot
$addon = Join-Path $repo "examples\basic_npc\addon"
$dist = Join-Path $repo "dist"

if (-not (Test-Path $addon)) {
    throw "addon folder missing: $addon`nrun first: powershell -File examples/basic_npc/build.ps1"
}

# --- completeness check ------------------------------------------------
$required = @(
    "addoninfo.txt",
    "gameinfo.gi",
    "cfg\gamemode_custom_server.cfg",
    "maps\npc_bootstrap.vpk",
    "scripts\vscripts\build\npcbasic.vjs_c"
)

$missing = @()
foreach ($rel in $required) {
    if (-not (Test-Path (Join-Path $addon $rel))) { $missing += $rel }
}
if ($missing.Count -gt 0) {
    throw "incomplete addon, missing:`n  " + ($missing -join "`n  ")
}

# --- sanity checks -----------------------------------------------------
$cfg = Get-Content (Join-Path $addon "cfg\gamemode_custom_server.cfg") -Raw
if ($cfg -notmatch "spawn_group_load") { throw "cfg has no spawn_group_load" }
if ($cfg -notmatch "sv_cheats") { throw "cfg has no sv_cheats" }

$cfgBytes = [IO.File]::ReadAllBytes((Join-Path $addon "cfg\gamemode_custom_server.cfg"))
if ($cfgBytes.Length -ge 3 -and $cfgBytes[0] -eq 0xEF -and $cfgBytes[1] -eq 0xBB -and $cfgBytes[2] -eq 0xBF) {
    throw "cfg has a UTF-8 BOM; workshop commands will silently fail"
}

$gi = Get-Content (Join-Path $addon "gameinfo.gi") -Raw
if ($gi -notmatch '"characters"') { throw "addon gameinfo.gi does not include characters" }

$script = Join-Path $addon "scripts\vscripts\build\npcbasic.vjs_c"
if ((Get-Item $script).Length -lt 5000) { throw "compiled script looks too small" }

# --- pack --------------------------------------------------------------
New-Item -ItemType Directory -Force -Path $dist | Out-Null
$zip = Join-Path $dist "basic_npc-v$Version.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }

# Ship a top-level folder so users can drop it straight into csgo_addons.
$stage = Join-Path $env:TEMP "npc_pkg_$([guid]::NewGuid().ToString('N'))"
$target = Join-Path $stage "basic_npc"
New-Item -ItemType Directory -Force -Path $target | Out-Null
Copy-Item (Join-Path $addon "*") $target -Recurse -Force

Compress-Archive -Path $target -DestinationPath $zip -CompressionLevel Optimal
Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue

$size = (Get-Item $zip).Length
Write-Host "ok      $zip"
Write-Host "bytes   $size"
Write-Host "files   $($required.Count) checked"
Write-Host ""
Write-Host "install: extract into  <cs2>\content\csgo_addons\"
Write-Host "launch : cs2.exe -steam -insecure -console -condebug -worldwide"
Write-Host "         -disable_workshop_command_filtering"
Write-Host "         +game_type 3 +game_mode 0 +map de_dust2"
Write-Host "         customgamemode <id> nomapvalidation true +sv_lan 1"
