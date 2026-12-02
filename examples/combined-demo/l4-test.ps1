# L4 stability: ten rounds, per-round accounting, hook growth check.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File examples/combined-demo/l4-test.ps1
#
# Uses dynamic_bomb as a loader, restores it afterwards, writes a report to
# _workshop_analysis/release/dynamic_bomb/l4-report.txt
# ASCII only.

param(
    [string]$Cs2Root = "D:\Soft\Steam\steamapps\common\Counter-Strike Global Offensive",
    [string]$RconHost = "10.123.45.164",
    [int]$RconPort = 27015,
    [string]$RconPassword = "test123",
    [int]$Rounds = 10,
    [int]$WaitSeconds = 75
)

$ErrorActionPreference = "Stop"

$Repo = "D:\Works\CS2\cs2-npc-framework"
$Example = Join-Path $Repo "examples\combined-demo"
$Addon = Join-Path $Example "addon"
$Exe = "D:\Works\CS2\_workshop_analysis\release\tools\CS2-Workshop-Manager\CLI\bin\Release\CS2WorkshopManager-CLI.exe"
$GameDir = Join-Path $Cs2Root "game\csgo_addons\dynamic_bomb"
$GameExe = Join-Path $Cs2Root "game\bin\win64\cs2.exe"
$OnlineInfo = Join-Path $Cs2Root "game\csgo\backup\Online\gameinfo.gi"
$WithBotsInfo = Join-Path $Cs2Root "game\csgo\backup\WithBots\gameinfo.gi"
$Log = Join-Path $Cs2Root "game\csgo\console.log"
$Template = Join-Path $Cs2Root "game\csgo_addons\dynamic_bomb_mirage"
$ReportPath = "D:\Works\CS2\_workshop_analysis\release\dynamic_bomb\l4-report.txt"
$Id = "3848979195"

. (Join-Path $Repo "scripts\rcon.ps1")

Get-Process cs2 -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 3
Copy-Item $OnlineInfo (Join-Path $Cs2Root "game\csgo\gameinfo.gi") -Force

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
    "sv_cheats 1`nmp_roundtime 0.25`nmp_roundtime_defuse 0.25`nmp_freezetime 1`nspawn_group_load arena_bootstrap`nsay [arena] de_dust2 map cfg loaded`n",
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
    '-steam', '-insecure', '-console', '-condebug', '-worldwide', '-usercon',
    '-disable_workshop_command_filtering',
    '+rcon_password', $RconPassword,
    '+game_type', '3', '+game_mode', '0', '+map', 'de_dust2',
    'customgamemode', $Id, 'nomapvalidation', 'true', '+sv_lan', '1',
    '+bot_quota', '0', '+bot_kick'
)
Write-Host ("pid=" + $Proc.Id)

$deadline = (Get-Date).AddSeconds($WaitSeconds + 60)
while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 1
    if ((Test-Path $Log) -and (Select-String -Path $Log -Pattern '\[arena\] round start' -Quiet)) { break }
}
Write-Host "first round started"

# wait for N rounds
$end = (Get-Date).AddSeconds(600)
while ((Get-Date) -lt $end) {
    Start-Sleep -Seconds 5
    if (Test-Path $Log) {
        $starts = (Select-String -Path $Log -Pattern '\[arena\] round start' -AllMatches | Measure-Object).Count
        if ($starts -ge $Rounds) { break }
    }
}
Write-Host "rounds collected"

Start-Sleep -Seconds 3

# final npc_status through rcon
$status = ""
try { $status = Send-Rcon -HostName $RconHost -Port $RconPort -Password $RconPassword -Command "npc_status" } catch { $status = "rcon failed: " + $_.Exception.Message }

Copy-Item $WithBotsInfo (Join-Path $Cs2Root "game\csgo\gameinfo.gi") -Force

# ---- analyse ----
$lines = @()
if (Test-Path $Log) { $lines = Get-Content $Log }

$starts = @($lines | Select-String -Pattern '\[arena\] round start')
$ends = @($lines | Select-String -Pattern '\[arena\] round end')
$ready = @($lines | Select-String -Pattern '\[arena\] ready')
$installed = @($lines | Select-String -Pattern '\[hud\] installed')
$errors = @($lines | Select-String -Pattern '\[cs_script\].*(error|Error|Exception|ReferenceError)')
$hooks = @($lines | Select-String -Pattern 'npcOnTick registered')
$agents = @($lines | Select-String -Pattern '\[npc\] agents 4/4')

$lastHook = if ($hooks.Count -gt 0) { $hooks[-1].Line } else { "none" }

$report = @()
$report += "L4 stability report"
$report += "rounds requested: $Rounds"
$report += "round start lines: " + $starts.Count
$report += "round end lines:   " + $ends.Count
$report += "arena ready lines: " + $ready.Count
$report += "hud installed:     " + $installed.Count
$report += "npc agents 4/4:    " + $agents.Count
$report += "error lines:       " + $errors.Count
$report += "last hook line:    " + $lastHook.Trim()
$report += "npc_status:        " + ($status -replace "`r?`n", " ").Trim()
$report += ""

$ok = $true
if ($starts.Count -lt $Rounds) { $report += "FAIL: fewer round starts than requested"; $ok = $false }
if ($ends.Count -lt ($Rounds - 1)) { $report += "FAIL: fewer round ends than expected"; $ok = $false }
if ($ready.Count -ne 1) { $report += "FAIL: arena ready appeared " + $ready.Count + " times"; $ok = $false }
if ($installed.Count -ne 1) { $report += "FAIL: hud installed " + $installed.Count + " times"; $ok = $false }
if ($errors.Count -gt 0) { $report += "FAIL: error lines present"; $ok = $false }
if ($agents.Count -lt 1) { $report += "FAIL: npc agents line missing"; $ok = $false }

# hook growth: total must stay fixed at the number registered at startup
if ($hooks.Count -gt 0) {
    $totals = @()
    foreach ($h in $hooks) {
        if ($h.Line -match 'total=(\d+)') { $totals += [int]$Matches[1] }
    }
    $unique = $totals | Select-Object -Unique
    if ($unique.Count -gt 1) { $report += "FAIL: hook total grew across rounds: " + ($unique -join ","); $ok = $false }
    else { $report += "hook total fixed at " + $unique[0] }
}

$report += ""
$report += if ($ok) { "RESULT: PASS" } else { "RESULT: FAIL" }

$report | ForEach-Object { Write-Host $_ }
[IO.File]::WriteAllLines($ReportPath, $report, (New-Object Text.UTF8Encoding($false)))
Write-Host ("report=" + $ReportPath)

# restore
Copy-Item (Join-Path $Template "scripts\vscripts\build\dynamicbo.vjs_c") (Join-Path $GameDir "scripts\vscripts\build\dynamicbo.vjs_c") -Force
Copy-Item (Join-Path $Template "cfg\maps\*.cfg") (Join-Path $GameDir "cfg\maps\") -Force
Copy-Item (Join-Path $Template "maps\combat_bootstrap_vmap0000000.vpk") (Join-Path $GameDir "maps\combat_bootstrap_vmap0000000.vpk") -Force
[IO.File]::WriteAllText((Join-Path $GameDir "addoninfo.txt"), "{`n    maps = [ `"de_dust2`" ]`n    IsPlayable = true`n    IsTemplate = false`n    HideInTools = false`n}`n", (New-Object Text.UTF8Encoding($false)))
Remove-Item (Join-Path $GameDir "maps\arena_bootstrap.vpk") -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $GameDir "scripts\vscripts\build\arena.vjs_c") -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $GameDir "panorama") -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "dynamic_bomb restored"
