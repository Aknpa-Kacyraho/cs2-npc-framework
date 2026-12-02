# Write a sha256 manifest of an addon folder, and compare two manifests.
#
#   powershell -File scripts/addon-manifest.ps1 -AddonDir <dir> -OutFile <json>
#   powershell -File scripts/addon-manifest.ps1 -Compare <a.json> <b.json>
#
# Why: an addon can be rebuilt, copied and uploaded while one of those steps
# silently uses a stale copy. Byte totals miss rename/swap cases, hashes do not.
# ASCII only.

param(
    [string]$AddonDir = "",
    [string]$OutFile = "",
    [string[]]$Compare = @()
)

$ErrorActionPreference = "Stop"

function Get-Manifest([string]$Dir) {
    $root = (Resolve-Path $Dir).Path.TrimEnd('\')
    $files = Get-ChildItem $Dir -Recurse -File | Sort-Object FullName

    $entries = foreach ($f in $files) {
        $rel = $f.FullName.Replace($root + '\', '').Replace('\', '/')
        $hash = (Get-FileHash $f.FullName -Algorithm SHA256).Hash.ToLower()
        [PSCustomObject]@{
            path   = $rel
            size   = $f.Length
            sha256 = $hash
        }
    }

    return @($entries)
}

if ($Compare.Count -eq 2) {
    $a = Get-Content $Compare[0] -Raw | ConvertFrom-Json
    $b = Get-Content $Compare[1] -Raw | ConvertFrom-Json

    $mapA = @{}
    foreach ($e in $a) { $mapA[$e.path] = $e }
    $mapB = @{}
    foreach ($e in $b) { $mapB[$e.path] = $e }

    $errors = 0

    foreach ($path in $mapA.Keys) {
        if (-not $mapB.ContainsKey($path)) {
            Write-Host ("MISSING in B: " + $path)
            $errors++
            continue
        }
        if ($mapA[$path].sha256 -ne $mapB[$path].sha256) {
            Write-Host ("DIFF    " + $path)
            Write-Host ("        A " + $mapA[$path].size + " bytes " + $mapA[$path].sha256.Substring(0, 16))
            Write-Host ("        B " + $mapB[$path].size + " bytes " + $mapB[$path].sha256.Substring(0, 16))
            $errors++
        }
    }

    foreach ($path in $mapB.Keys) {
        if (-not $mapA.ContainsKey($path)) {
            Write-Host ("EXTRA in B: " + $path)
            $errors++
        }
    }

    if ($errors -eq 0) {
        Write-Host ("manifests match (" + $mapA.Count + " files)")
        exit 0
    }

    Write-Host ("$errors difference(s)")
    exit 1
}

if (-not $AddonDir) { throw "need -AddonDir or -Compare a.json b.json" }
if (-not $OutFile) { $OutFile = Join-Path (Split-Path -Parent $AddonDir) "manifest.json" }

$manifest = Get-Manifest $AddonDir
$manifest | ConvertTo-Json -Depth 3 | Set-Content -Path $OutFile -Encoding UTF8

$total = ($manifest | Measure-Object -Property size -Sum).Sum
Write-Host ("files   " + $manifest.Count)
Write-Host ("bytes   " + $total)
Write-Host ("written " + $OutFile)
