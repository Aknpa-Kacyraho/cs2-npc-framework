# Build the hello-npc example addon.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File examples/hello-npc/build.ps1

param(
    [string]$Cs2Root = "D:\Soft\Steam\steamapps\common\Counter-Strike Global Offensive"
)

$ErrorActionPreference = "Stop"

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = Split-Path -Parent (Split-Path -Parent $here)
$core = Join-Path $repo "dist\npc_core.vjs"
$src = Join-Path $here "src\demo.vjs"
$addon = Join-Path $here "addon"
$short = "hellonpc"
$rc = Join-Path $Cs2Root "game\bin\win64\resourcecompiler.exe"

if (-not (Test-Path $core)) { throw "missing $core - run: node scripts/build.js" }
if (-not (Test-Path $src)) { throw "missing $src" }
if (-not (Test-Path $rc)) { throw "resourcecompiler not found: $rc" }

# 1. bundle: runtime first, then the user's demo code
$runtime = [IO.File]::ReadAllText($core)
$demo = [IO.File]::ReadAllText($src)

$bundle = @"
import { Instance, Console } from "cs_script/point_script";

// __RUNTIME__

$runtime

// ================================================================
// your code below this line
// ================================================================

$demo
"@

# 2. compile
$compileDir = Join-Path $Cs2Root "content\csgo_addons\hellonpc_build\maps\scripts"
New-Item -ItemType Directory -Force -Path $compileDir | Out-Null
$tmpJs = Join-Path $compileDir "$short.js"
[IO.File]::WriteAllText($tmpJs, $bundle, (New-Object Text.UTF8Encoding($false)))

& $rc -i $tmpJs -game (Join-Path $Cs2Root "game\csgo") -novpk | Out-Null
$compiled = Join-Path $Cs2Root "game\csgo_addons\hellonpc_build\maps\scripts\$short.vjs_c"
if (-not (Test-Path $compiled)) { throw "script compile failed: $compiled" }

# 3. assemble addon
$scriptDir = Join-Path $addon "scripts\vscripts\build"
New-Item -ItemType Directory -Force -Path $scriptDir | Out-Null
Copy-Item $compiled (Join-Path $scriptDir "$short.vjs_c") -Force

$cfgDir = Join-Path $addon "cfg\maps"
New-Item -ItemType Directory -Force -Path $cfgDir | Out-Null
[IO.File]::WriteAllText(
    (Join-Path $cfgDir "de_dust2.cfg"),
    "sv_cheats 1`nspawn_group_load npc_bootstrap`nsay [hello-npc] cfg loaded`n",
    (New-Object Text.UTF8Encoding($false))
)

# command-line launch also runs gamemode_custom_server.cfg; it must NOT load the
# spawn group again or the map ends up with two sets of NPCs.
$cfgRoot = Join-Path $addon "cfg"
[IO.File]::WriteAllText(
    (Join-Path $cfgRoot "gamemode_custom_server.cfg"),
    "sv_cheats 1`nsay [npc] gamemode cfg loaded`n",
    (New-Object Text.UTF8Encoding($false))
)

[IO.File]::WriteAllText(
    (Join-Path $addon "addoninfo.txt"),
    "{`n    maps = [ `"de_dust2`" ]`n    IsPlayable = true`n    IsTemplate = false`n    HideInTools = false`n}`n",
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

# 4. reuse the bootstrap vmap from basic_npc
$vmapSrc = Join-Path $repo "examples\basic_npc\maps\npc_bootstrap.vmap"
if (Test-Path $vmapSrc) {
    $vmapDir = Join-Path $Cs2Root "content\csgo_addons\hellonpc_build\maps"
    Copy-Item $vmapSrc (Join-Path $vmapDir "npc_bootstrap.vmap") -Force
    & $rc -threads 4 -fshallow -maxtextureres 256 -dxlevel 110 -quiet -unbufferedio -noassert `
        -i (Join-Path $vmapDir "npc_bootstrap.vmap") -world -phys -nolightmaps -retail -breakpad -nop4 | Out-Null

    $vmapOut = Join-Path $Cs2Root "game\csgo_addons\hellonpc_build\maps\npc_bootstrap.vpk"
    if (Test-Path $vmapOut) {
        $mapDir = Join-Path $addon "maps"
        New-Item -ItemType Directory -Force -Path $mapDir | Out-Null
        Copy-Item $vmapOut (Join-Path $mapDir "npc_bootstrap.vpk") -Force
    }
}

# 5. clean
Remove-Item $tmpJs -Force -ErrorAction SilentlyContinue
Remove-Item $compiled -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $Cs2Root "content\csgo_addons\hellonpc_build") -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $Cs2Root "game\csgo_addons\hellonpc_build") -Recurse -Force -ErrorAction SilentlyContinue

$size = (Get-ChildItem $addon -Recurse -File | Measure-Object Length -Sum).Sum
Write-Host "ok      $addon"
Write-Host "script  scripts/vscripts/build/$short.vjs_c"
Write-Host "bytes   $size"
