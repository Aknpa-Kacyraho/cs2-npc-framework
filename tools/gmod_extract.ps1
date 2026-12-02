# Extract a Garry's Mod .gma addon into a folder.
# Usage:
#   .\gmod_extract.ps1 -Gma "D:\Soft\Steam\steamapps\workshop\content\4000\3835965086\gmpublisher.gma" -Out "D:\Works\CS2\_workshop_analysis\release\gmod_npc\cod"

param(
    [Parameter(Mandatory = $true)]
    [string]$Gma,

    [Parameter(Mandatory = $true)]
    [string]$Out
)

$ErrorActionPreference = "Stop"

$gmad = Join-Path ${env:ProgramFiles(x86)} "Steam\steamapps\common\GarrysMod\bin\gmad.exe"
if (-not (Test-Path $gmad)) {
    $gmad = "D:\Soft\Steam\steamapps\common\GarrysMod\bin\gmad.exe"
}
if (-not (Test-Path $gmad)) {
    throw "gmad.exe not found. Set the correct Garry's Mod install path."
}
if (-not (Test-Path $Gma)) {
    throw "GMA not found: $Gma"
}

New-Item -ItemType Directory -Force -Path $Out | Out-Null

Write-Host "Extracting $Gma -> $Out"
& $gmad extract -file $Gma -out $Out -quiet
if ($LASTEXITCODE -ne 0) {
    throw "gmad extract failed with exit code $LASTEXITCODE"
}

$models = (Get-ChildItem $Out -Recurse -File -Filter "*.mdl" -ErrorAction SilentlyContinue | Measure-Object).Count
$lua = (Get-ChildItem $Out -Recurse -File -Filter "*.lua" -ErrorAction SilentlyContinue | Measure-Object).Count
$sounds = (Get-ChildItem $Out -Recurse -File -Include "*.wav", "*.mp3" -ErrorAction SilentlyContinue | Measure-Object).Count

Write-Host "Done. mdl=$models lua=$lua audio=$sounds"
Write-Host "Next: see docs/GMOD-PORTING.md for model/animation conversion."
