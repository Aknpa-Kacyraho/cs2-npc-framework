# Hide all unfinished framework workshop items (private, recoverable).
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\unpublish-framework-items.ps1
#
# Prerequisite: Steam is logged in. "NotLoggedOn" means it is not.
# Items are not deleted, only made private; edit --visibility friendsonly restores.
# ASCII only.

$ErrorActionPreference = "Stop"

$exe = "D:\Works\CS2\_workshop_analysis\release\tools\CS2-Workshop-Manager\CLI\bin\Release\CS2WorkshopManager-CLI.exe"

$items = @(
    @{ id = "3848979195"; name = "CS2 NPC Framework - Dust II" },
    @{ id = "3849482808"; name = "CS2 NPC Framework - Mirage" },
    @{ id = "3849482920"; name = "CS2 NPC Framework - Inferno" },
    @{ id = "3849482944"; name = "CS2 NPC Framework - Office" },
    @{ id = "3849482966"; name = "CS2 NPC Framework - Italy" },
    @{ id = "3849531279"; name = "CS2 Mod Framework - Playground Demo" },
    @{ id = "3848966733"; name = "CS2 Mod Framework Demo Map (old)" }
)

$ok = 0
$failed = 0

foreach ($item in $items) {
    $out = & $exe edit --id $item.id --visibility private 2>&1 | Out-String
    if ($LASTEXITCODE -eq 0) {
        Write-Host ("private  " + $item.id + "  " + $item.name)
        $ok++
    } else {
        $reason = ($out -split "`n" | Where-Object { $_ -match 'failed|NotLogged' } | Select-Object -First 1)
        Write-Host ("FAILED   " + $item.id + "  " + $item.name + "  " + $reason)
        $failed++
    }
}

Write-Host ""
Write-Host ("hidden: $ok, failed: $failed")

if ($failed -gt 0) {
    Write-Host "If the reason is NotLoggedOn, sign in to Steam and run this script again."
    exit 1
}
exit 0
