# Build the runnable example addon from dist/npc_core.vjs.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File examples/basic-weapon/build.ps1
#
# Output: examples/basic-weapon/addon/  (a complete addon folder)
#
# Requires CS2 installed; uses its resourcecompiler to turn the script into .vjs_c.

param(
    [string]$Cs2Root = "D:\Soft\Steam\steamapps\common\Counter-Strike Global Offensive"
)

$ErrorActionPreference = "Stop"

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = Split-Path -Parent (Split-Path -Parent $here)
$core = Join-Path $repo "dist\weapon_core.vjs"
$short = "weapondemo"
$addon = Join-Path $here "addon"
$rc = Join-Path $Cs2Root "game\bin\win64\resourcecompiler.exe"

if (-not (Test-Path $core)) { throw "missing $core — run: node scripts/build.js" }
if (-not (Test-Path $rc)) { throw "resourcecompiler not found: $rc" }

# 1. bundle runtime + demo
# This example must NOT include the NPC module. It used to end with npcSetup(...),
# copied from basic_npc, which threw at load time.
$runtime = [IO.File]::ReadAllText($core)
$demo = [IO.File]::ReadAllText((Join-Path $here "src\demo.vjs"))
$head = @'
import { Instance, Console } from "cs_script/point_script";

// __RUNTIME__

'@
$bundle = $head + $runtime + "`n" + $demo

# 2. compile to .vjs_c
$compileDir = Join-Path $Cs2Root "content\csgo_addons\weapondemo_build\maps\scripts"
New-Item -ItemType Directory -Force -Path $compileDir | Out-Null
$tmpJs = Join-Path $compileDir "$short.js"
[IO.File]::WriteAllText($tmpJs, $bundle, (New-Object Text.UTF8Encoding($false)))

& $rc -i $tmpJs -game (Join-Path $Cs2Root "game\csgo") -novpk | Out-Null
$compiled = Join-Path $Cs2Root "game\csgo_addons\weapondemo_build\maps\scripts\$short.vjs_c"
if (-not (Test-Path $compiled)) { throw "script compile failed: $compiled" }

# 3. assemble addon folder
$scriptDir = Join-Path $addon "scripts\vscripts\build"
New-Item -ItemType Directory -Force -Path $scriptDir | Out-Null
Copy-Item $compiled (Join-Path $scriptDir "$short.vjs_c") -Force

$cfgDir = Join-Path $addon "cfg\maps"
New-Item -ItemType Directory -Force -Path $cfgDir | Out-Null
[IO.File]::WriteAllText(
    (Join-Path $cfgDir "de_dust2.cfg"),
    "sv_cheats 1`nspawn_group_load weapon_bootstrap`nsay [weapon] de_dust2 map cfg loaded`n",
    (New-Object Text.UTF8Encoding($false))
)

# command-line launch also runs gamemode_custom_server.cfg; it must NOT load the
# spawn group again or the map ends up with two sets of NPCs.
$cfgRoot = Join-Path $addon "cfg"
[IO.File]::WriteAllText(
    (Join-Path $cfgRoot "gamemode_custom_server.cfg"),
    "sv_cheats 1`nsay [weapon] gamemode cfg loaded`n",
    (New-Object Text.UTF8Encoding($false))
)

[IO.File]::WriteAllText(
    (Join-Path $addon "addoninfo.txt"),
    @'
{
    maps = [ "de_dust2" ]
    IsPlayable = true
    IsTemplate = false
    HideInTools = false
}
'@,
    (New-Object Text.UTF8Encoding($false))
)

[IO.File]::WriteAllText(
    (Join-Path $addon "gameinfo.gi"),
    @'
"GameInfo"
{
	AddonConfig
	{
		"VpkDirectories"
		{
			"include"		"characters"
			"include"		"models"
			"include"		"materials"
			"include"		"particles"
			"include"		"cfg"
			"include"		"maps"
			"include"		"scripts"
			"include"		"addoninfo.txt"
		}
		"AllowAddonDownload"		"1"
	}
}
'@,
    (New-Object Text.UTF8Encoding($false))
)

# 4. compile the bootstrap vmap into the addon
$vmapSrc = Join-Path $here "maps\weapon_bootstrap.vmap"
if (-not (Test-Path $vmapSrc)) { throw "missing $vmapSrc" }

$vmapDir = Join-Path $Cs2Root "content\csgo_addons\weapondemo_build\maps"
New-Item -ItemType Directory -Force -Path $vmapDir | Out-Null
Copy-Item $vmapSrc (Join-Path $vmapDir "weapon_bootstrap.vmap") -Force

& $rc -threads 4 -fshallow -maxtextureres 256 -dxlevel 110 -quiet -unbufferedio -noassert `
    -i (Join-Path $vmapDir "weapon_bootstrap.vmap") -world -phys -nolightmaps -retail -breakpad -nop4 | Out-Null
if ($LASTEXITCODE -ne 0) { throw "vmap compile failed: $LASTEXITCODE" }

$vmapOut = Join-Path $Cs2Root "game\csgo_addons\weapondemo_build\maps\weapon_bootstrap.vpk"
if (-not (Test-Path $vmapOut)) { throw "vmap output missing: $vmapOut" }

$mapDir = Join-Path $addon "maps"
New-Item -ItemType Directory -Force -Path $mapDir | Out-Null
Copy-Item $vmapOut (Join-Path $mapDir "weapon_bootstrap.vpk") -Force

# 5. clean temp
Remove-Item $tmpJs -Force -ErrorAction SilentlyContinue
Remove-Item $compiled -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $Cs2Root "content\csgo_addons\weapondemo_build") -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $Cs2Root "game\csgo_addons\weapondemo_build") -Recurse -Force -ErrorAction SilentlyContinue

$size = (Get-ChildItem $addon -Recurse -File | Measure-Object Length -Sum).Sum
Write-Host "ok      $addon"
Write-Host "script  scripts/vscripts/build/$short.vjs_c"
Write-Host "map     maps/weapon_bootstrap.vpk"
Write-Host "bytes   $size"
Write-Host ""
Write-Host "next: copy the addon folder into content/csgo_addons/ or upload it as a workshop item."
Write-Host "      notes: the vmap compile needs the Online gameinfo.gi."
