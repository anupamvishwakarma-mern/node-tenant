#!/usr/bin/env pwsh
# publish-all.ps1
# Run from the project root: .\publish-all.ps1
# Make sure you are logged in first: npm login

$ErrorActionPreference = "Continue"
$Root = $PSScriptRoot

# Only the REQUIRED packages are published (see process.md §2).
# OPTIONAL / DELAYED packages are scaffolds — do NOT add them here until they
# have tests + verified docs. Order matters: tenant-core first.
# Uses `pnpm publish`, which rewrites "workspace:^" dependencies to real versions.
# (Plain `npm publish` would NOT — never use it in this repo.)
$packages = @(
    "tenant-core",
    "tenant-express",
    "tenant-mongoose",
    "tenant-mongodb",
    "tenant-storage-mongodb"
)

$success = @()
$failed  = @()

Write-Host "`n========================================" -ForegroundColor Magenta
Write-Host "  @node-tenant -- Publishing All Packages" -ForegroundColor Magenta
Write-Host "========================================`n" -ForegroundColor Magenta

foreach ($pkg in $packages) {
    $pkgPath = Join-Path $Root "packages\$pkg"

    if (-Not (Test-Path $pkgPath)) {
        Write-Host "Warning: Skipping $pkg -- folder not found" -ForegroundColor Yellow
        $failed += $pkg
        continue
    }

    Write-Host "Publishing $pkg ..." -ForegroundColor Cyan

    Push-Location $pkgPath
    $result = pnpm publish --access public --no-git-checks 2>&1
    $exitCode = $LASTEXITCODE
    Pop-Location

    if ($exitCode -eq 0) {
        Write-Host "   OK: $pkg published successfully`n" -ForegroundColor Green
        $success += $pkg
    } else {
        Write-Host "   FAILED: $pkg`n$result`n" -ForegroundColor Red
        $failed += $pkg
    }
}

Write-Host "`n==============================" -ForegroundColor Magenta
Write-Host "  PUBLISH SUMMARY" -ForegroundColor Magenta
Write-Host "==============================" -ForegroundColor Magenta
Write-Host "Published ($($success.Count)):" -ForegroundColor Green
$success | ForEach-Object { Write-Host "   - $_" -ForegroundColor Green }

if ($failed.Count -gt 0) {
    Write-Host "`nFailed ($($failed.Count)):" -ForegroundColor Red
    $failed | ForEach-Object { Write-Host "   - $_" -ForegroundColor Red }
}

Write-Host "`nDone!`n" -ForegroundColor Magenta
