# CD-03-A: kill NPCs through RCON and watch the HUD counter.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File examples/combined-demo/cd03a-test.ps1
#
# Uses the published framework_arena item (3849531279). Needs the Online gameinfo
# and -usercon +rcon_password on the command line.
# ASCII only.

param(
    [string]$Cs2Root = "D:\Soft\Steam\steamapps\common\Counter-Strike Global Offensive",
    [string]$ItemId = "3849531279",
    [string]$RconHost = "172.25.80.1",
    [int]$RconPort = 27015,
    [string]$RconPassword = "test123",
    [int]$WaitSeconds = 90
)

$ErrorActionPreference = "Stop"

$ScriptDir = $PSScriptRoot
$Repo = Split-Path -Parent (Split-Path -Parent $ScriptDir)
. (Join-Path $Repo "scripts\rcon.ps1")

$GameExe = Join-Path $Cs2Root "game\bin\win64\cs2.exe"
$OnlineInfo = Join-Path $Cs2Root "game\csgo\backup\Online\gameinfo.gi"
$WithBotsInfo = Join-Path $Cs2Root "game\csgo\backup\WithBots\gameinfo.gi"
$Log = Join-Path $Cs2Root "game\csgo\console.log"

Get-Process cs2 -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 3
Copy-Item $OnlineInfo (Join-Path $Cs2Root "game\csgo\gameinfo.gi") -Force

if (Test-Path $Log) { Remove-Item $Log -Force }

$Proc = Start-Process -FilePath $GameExe -WorkingDirectory (Split-Path -Parent $GameExe) -PassThru -ArgumentList @(
    '-steam', '-insecure', '-console', '-condebug', '-worldwide', '-usercon',
    '-disable_workshop_command_filtering',
    '+rcon_password', $RconPassword,
    '+game_type', '3', '+game_mode', '0', '+map', 'de_dust2',
    'customgamemode', $ItemId, 'nomapvalidation', 'true', '+sv_lan', '1',
    '+bot_quota', '0', '+bot_kick'
)
Write-Host ("pid=" + $Proc.Id)
Start-Sleep -Seconds $WaitSeconds

# wait until the arena script reports it is ready
$deadline = (Get-Date).AddSeconds(60)
while ((Get-Date) -lt $deadline) {
    if ((Test-Path $Log) -and (Select-String -Path $Log -Pattern '\[arena\] ready' -Quiet)) { break }
    Start-Sleep -Seconds 1
}

Write-Host "---- killing four NPCs through rcon ----"
for ($i = 1; $i -le 4; $i++) {
    try {
        $resp = Send-Rcon -HostName $RconHost -Port $RconPort -Password $RconPassword -Command "npc_kill"
        Write-Host ("kill " + $i + " -> " + ($resp -replace "`r?`n", " ").Trim())
    } catch {
        Write-Host ("kill " + $i + " failed: " + $_.Exception.Message)
    }
    Start-Sleep -Seconds 2
}

Start-Sleep -Seconds 3

# stay in game a little so the HUD refresh runs
Start-Sleep -Seconds 2

Copy-Item $WithBotsInfo (Join-Path $Cs2Root "game\csgo\gameinfo.gi") -Force

if (Test-Path $Log) {
    Write-Host "---- log ----"
    Get-Content $Log | Select-String -Pattern '\[arena\]|\[npc\] (kill|death|cleanup)' | Select-Object -Last 25 | ForEach-Object { $_.Line }
}
