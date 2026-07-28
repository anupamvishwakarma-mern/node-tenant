#!/usr/bin/env pwsh
# publish-all.ps1
# Run from the project root: .\publish-all.ps1
# Make sure you are logged in first: npm login

$ErrorActionPreference = "Continue"
$Root = $PSScriptRoot

$packages = @(
    "tenant-core",
    "tenant-express",
    "tenant-fastify",
    "tenant-nestjs",
    "tenant-next",
    "tenant-mongodb",
    "tenant-mongoose",
    "tenant-mysql",
    "tenant-postgres",
    "tenant-prisma",
    "tenant-sequelize",
    "tenant-typeorm",
    "tenant-sqlserver",
    "tenant-relations",
    "tenant-organizations",
    "tenant-ai",
    "tenant-cli",
    "tenant-storage-mongodb",
    "tenant-storage-prisma",
    "tenant-storage-sequelize",
    "tenant-storage-typeorm"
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
