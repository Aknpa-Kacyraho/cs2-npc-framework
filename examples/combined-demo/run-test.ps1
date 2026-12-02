# Build + deploy + run Framework Arena, then screenshot and print the log.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File examples/combined-demo/run-test.ps1
#
# Uses the dynamic_bomb workshop item as a loader. Restores WithBots on exit.
# ASCII only.

param(
    [string]$Cs2Root = "D:\Soft\Steam\steamapps\common\Counter-Strike Global Offensive",
    [int]$WaitSeconds = 90,
    [int]$Shots = 3,
    [string]$ShotPrefix = "arena-run"
)

$ErrorActionPreference = "Stop"

$ScriptDir = $PSScriptRoot
$Repo = Split-Path -Parent (Split-Path -Parent $ScriptDir)
$Addon = Join-Path $ScriptDir "addon"
$Exe = "D:\Works\CS2\_workshop_analysis\release\tools\CS2-Workshop-Manager\CLI\bin\Release\CS2WorkshopManager-CLI.exe"
$GameDir = Join-Path $Cs2Root "game\csgo_addons\dynamic_bomb"
$GameExe = Join-Path $Cs2Root "game\bin\win64\cs2.exe"
$OnlineInfo = Join-Path $Cs2Root "game\csgo\backup\Online\gameinfo.gi"
$WithBotsInfo = Join-Path $Cs2Root "game\csgo\backup\WithBots\gameinfo.gi"
$Log = Join-Path $Cs2Root "game\csgo\console.log"
$ShotDir = "D:\Works\CS2\_workshop_analysis\release\dynamic_bomb"
$Id = "3848979195"

Get-Process cs2 -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 3

# Workshop cfg only runs with the Online gameinfo.
Copy-Item $OnlineInfo (Join-Path $Cs2Root "game\csgo\gameinfo.gi") -Force

Remove-Item $Addon -Recurse -Force -ErrorAction SilentlyContinue
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $ScriptDir "build.ps1") | Out-Null
if (-not (Test-Path (Join-Path $Addon "panorama"))) { throw "build failed" }

Remove-Item (Join-Path $GameDir "panorama") -Recurse -Force -ErrorAction SilentlyContinue
Copy-Item (Join-Path $Addon "panorama") (Join-Path $GameDir "panorama") -Recurse -Force
Copy-Item (Join-Path $Addon "scripts\vscripts\build\arena.vjs_c") (Join-Path $GameDir "scripts\vscripts\build\arena.vjs_c") -Force
Copy-Item (Join-Path $Addon "maps\arena_bootstrap.vpk") (Join-Path $GameDir "maps\arena_bootstrap.vpk") -Force

[IO.File]::WriteAllText(
    (Join-Path $GameDir "cfg\gamemode_custom_server.cfg"),
    "sv_cheats 1`nsay [arena] gamemode cfg loaded`n",
    (New-Object Text.UTF8Encoding($false))
)
[IO.File]::WriteAllText(
    (Join-Path $GameDir "cfg\maps\de_dust2.cfg"),
    "sv_cheats 1`nspawn_group_load arena_bootstrap`nmp_t_default_primary weapon_ak47`nmp_ct_default_primary weapon_ak47`nsay [arena] de_dust2 map cfg loaded`n",
    (New-Object Text.UTF8Encoding($false))
)

& $Exe upload --addon dynamic_bomb --id $Id --stage_only | Out-Null
$Stage = Join-Path $Cs2Root ("game\csgo_addons\vpks\" + $Id)
$Cache = "D:\Soft\Steam\steamapps\workshop\content\730\$Id"
Remove-Item (Join-Path $Cache "*.vpk") -Force -ErrorAction SilentlyContinue
Copy-Item (Join-Path $Stage ($Id + "_*.vpk")) $Cache -Force
Remove-Item $Stage -Recurse -Force -ErrorAction SilentlyContinue

if (Test-Path $Log) { Remove-Item $Log -Force }

$Proc = Start-Process -FilePath $GameExe -WorkingDirectory (Split-Path -Parent $GameExe) -PassThru -ArgumentList @(
    '-steam', '-insecure', '-console', '-condebug', '-worldwide',
    '-disable_workshop_command_filtering',
    '+game_type', '3', '+game_mode', '0', '+map', 'de_dust2',
    'customgamemode', $Id, 'nomapvalidation', 'true', '+sv_lan', '1',
    '+bot_quota', '0', '+bot_kick'
)
Write-Host ("pid=" + $Proc.Id)
Start-Sleep -Seconds $WaitSeconds

Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class ArenaShot {
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdcBlt, uint nFlags);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

for ($i = 1; $i -le $Shots; $i++) {
    $Game = Get-Process cs2 -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
    if (-not $Game) { Write-Host "no game window"; break }

    $Rect = New-Object ArenaShot+RECT
    [ArenaShot]::GetWindowRect($Game.MainWindowHandle, [ref]$Rect) | Out-Null
    $Bmp = New-Object System.Drawing.Bitmap(($Rect.Right - $Rect.Left), ($Rect.Bottom - $Rect.Top))
    $G = [System.Drawing.Graphics]::FromImage($Bmp)
    $Hdc = $G.GetHdc()
    [ArenaShot]::PrintWindow($Game.MainWindowHandle, $Hdc, 2) | Out-Null
    $G.ReleaseHdc($Hdc)
    $G.Dispose()
    $Path = Join-Path $ShotDir ($ShotPrefix + "-" + $i + ".png")
    $Bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
    $Bmp.Dispose()
    Write-Host ("shot " + $Path)
    Start-Sleep -Seconds 12
}

Copy-Item $WithBotsInfo (Join-Path $Cs2Root "game\csgo\gameinfo.gi") -Force

if (Test-Path $Log) {
    Write-Host "---- log ----"
    Get-Content $Log | Select-String -Pattern '\[arena\]|\[npc\]|\[hud\]|\[weapon\]' | Select-Object -Last 30 | ForEach-Object { $_.Line }
}
