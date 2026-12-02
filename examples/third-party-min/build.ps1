# Build the third-party-min example.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File examples/third-party-min/build.ps1
#
# Bundles dist/npc_core.vjs + dist/hud_core.vjs + src/mod.vjs.
# ASCII only.

param(
    [string]$Cs2Root = "D:\Soft\Steam\steamapps\common\Counter-Strike Global Offensive"
)

$ErrorActionPreference = "Stop"

$ScriptDir = $PSScriptRoot
if (-not $ScriptDir) { throw "cannot resolve script directory" }
$Repo = Split-Path -Parent (Split-Path -Parent $ScriptDir)

$NpcCore = Join-Path $Repo "dist\npc_core.vjs"
$HudCore = Join-Path $Repo "dist\hud_core.vjs"
$ModSrc = Join-Path $ScriptDir "src\mod.vjs"
$AddonDir = Join-Path $ScriptDir "addon"
$PanoramaSrc = Join-Path $ScriptDir "panorama"
$VmapSrc = Join-Path $ScriptDir "maps\toast_bootstrap.vmap"
$Short = "toast"
$Rc = Join-Path $Cs2Root "game\bin\win64\resourcecompiler.exe"
$CsgoGame = Join-Path $Cs2Root "game\csgo"

foreach ($required in @($NpcCore, $HudCore, $ModSrc, $PanoramaSrc, $VmapSrc, $Rc)) {
    if (-not (Test-Path $required)) { throw "missing: $required" }
}

# ---------- 1. bundle ----------
$CompileDir = Join-Path $Cs2Root "content\csgo_addons\toast_build\maps\scripts"
New-Item -ItemType Directory -Force -Path $CompileDir | Out-Null

$Bundle = @"
import { Instance, Console } from "cs_script/point_script";

// __NPC_CORE__

$([IO.File]::ReadAllText($NpcCore))

// __HUD_CORE__

$([IO.File]::ReadAllText($HudCore))

// __MOD__

$([IO.File]::ReadAllText($ModSrc))
"@

$TmpJs = Join-Path $CompileDir "$Short.js"
[IO.File]::WriteAllText($TmpJs, $Bundle, (New-Object Text.UTF8Encoding($false)))

& $Rc -i $TmpJs -game $CsgoGame -novpk | Out-Null
$Compiled = Join-Path $Cs2Root "game\csgo_addons\toast_build\maps\scripts\$Short.vjs_c"
if (-not (Test-Path $Compiled)) { throw "script compile failed" }

$ScriptOut = Join-Path $AddonDir "scripts\vscripts\build"
New-Item -ItemType Directory -Force -Path $ScriptOut | Out-Null
Copy-Item $Compiled (Join-Path $ScriptOut "$Short.vjs_c") -Force

# ---------- 2. panorama ----------
$PanoramaBuild = Join-Path $Cs2Root "content\csgo_addons\toast_build\panorama"
if (Test-Path $PanoramaBuild) { Remove-Item $PanoramaBuild -Recurse -Force }
Copy-Item $PanoramaSrc $PanoramaBuild -Recurse -Force

$VxmlIn = Join-Path $PanoramaBuild "layout\custom_game\toast.vxml"
& $Rc -i $VxmlIn -game $CsgoGame -nop4 | Out-Null

$PanoramaCompiled = Join-Path $Cs2Root "game\csgo_addons\toast_build\panorama"
$VxmlOut = Join-Path $PanoramaCompiled "layout\custom_game\toast.vxml_c"
$VcssOut = Join-Path $PanoramaCompiled "styles\custom_game\toast.vcss_c"
if (-not (Test-Path $VxmlOut)) { throw "panorama compile failed: $VxmlOut" }
if (-not (Test-Path $VcssOut)) { throw "panorama css compile failed: $VcssOut" }

$PanoramaOut = Join-Path $AddonDir "panorama"
if (Test-Path $PanoramaOut) { Remove-Item $PanoramaOut -Recurse -Force }
New-Item -ItemType Directory -Force -Path (Join-Path $PanoramaOut "layout\custom_game") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PanoramaOut "styles\custom_game") | Out-Null
Copy-Item $VxmlOut (Join-Path $PanoramaOut "layout\custom_game\toast.vxml_c") -Force
Copy-Item $VcssOut (Join-Path $PanoramaOut "styles\custom_game\toast.vcss_c") -Force
Copy-Item $VxmlIn (Join-Path $PanoramaOut "layout\custom_game\toast.xml") -Force
Copy-Item (Join-Path $PanoramaSrc "styles\custom_game\toast.css") (Join-Path $PanoramaOut "styles\custom_game\toast.css") -Force

# ---------- 3. cfg ----------
$CfgMaps = Join-Path $AddonDir "cfg\maps"
New-Item -ItemType Directory -Force -Path $CfgMaps | Out-Null

[IO.File]::WriteAllText(
    (Join-Path $CfgMaps "de_dust2.cfg"),
    "sv_cheats 1`nspawn_group_load toast_bootstrap`nsay [toast] de_dust2 map cfg loaded`n",
    (New-Object Text.UTF8Encoding($false))
)
[IO.File]::WriteAllText(
    (Join-Path $AddonDir "cfg\gamemode_custom_server.cfg"),
    "sv_cheats 1`nsay [toast] gamemode cfg loaded`n",
    (New-Object Text.UTF8Encoding($false))
)

# ---------- 4. addoninfo + gameinfo ----------
[IO.File]::WriteAllText(
    (Join-Path $AddonDir "addoninfo.txt"),
    "{`n    maps = [ `"de_dust2`" ]`n    IsPlayable = true`n    IsTemplate = false`n    HideInTools = false`n}`n",
    (New-Object Text.UTF8Encoding($false))
)

[IO.File]::WriteAllText(
    (Join-Path $AddonDir "gameinfo.gi"),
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
			"include"		"panorama"
			"include"		"addoninfo.txt"
		}
		"AllowAddonDownload"		"1"
	}
}
'@,
    (New-Object Text.UTF8Encoding($false))
)

# ---------- 5. vmap ----------
$VmapBuild = Join-Path $Cs2Root "content\csgo_addons\toast_build\maps"
New-Item -ItemType Directory -Force -Path $VmapBuild | Out-Null
Copy-Item $VmapSrc (Join-Path $VmapBuild "toast_bootstrap.vmap") -Force

& $Rc -threads 4 -fshallow -maxtextureres 256 -dxlevel 110 -quiet -unbufferedio -noassert `
    -i (Join-Path $VmapBuild "toast_bootstrap.vmap") -world -phys -nolightmaps -retail -breakpad -nop4 | Out-Null
if ($LASTEXITCODE -ne 0) { throw "vmap compile failed: $LASTEXITCODE" }

$VmapOut = Join-Path $Cs2Root "game\csgo_addons\toast_build\maps\toast_bootstrap.vpk"
if (-not (Test-Path $VmapOut)) { throw "vmap output missing" }

$MapOut = Join-Path $AddonDir "maps"
New-Item -ItemType Directory -Force -Path $MapOut | Out-Null
Copy-Item $VmapOut (Join-Path $MapOut "toast_bootstrap.vpk") -Force

# ---------- 6. clean ----------
Remove-Item $TmpJs -Force -ErrorAction SilentlyContinue
Remove-Item $Compiled -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $Cs2Root "content\csgo_addons\toast_build") -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $Cs2Root "game\csgo_addons\toast_build") -Recurse -Force -ErrorAction SilentlyContinue

$Size = (Get-ChildItem $AddonDir -Recurse -File | Measure-Object Length -Sum).Sum
Write-Host "ok      $AddonDir"
Write-Host "bytes   $Size"
Get-ChildItem $AddonDir -Recurse -File | ForEach-Object {
    Write-Host ("  " + $_.FullName.Replace($AddonDir + '\', '') + "  " + $_.Length)
}
