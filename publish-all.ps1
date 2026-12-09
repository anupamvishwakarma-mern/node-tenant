#!/usr/bin/env pwsh
# publish-all.ps1
# Run from the project root: .\publish-all.ps1
# Before: npm login, then `pnpm changeset version`, `pnpm install`, `pnpm build`
# With 2FA on npm, the script asks for a fresh authenticator code before each package.

$ErrorActionPreference = "Continue"
$Root = $PSScriptRoot

# Only the REQUIRED packages (5) and the PRISMA packages (2) are published (see process.md §2).
# OPTIONAL / DELAYED packages are scaffolds — do NOT add them here until they
# have tests + verified docs. Order matters: tenant-core first.
# Uses `pnpm publish`, which rewrites "workspace:^" dependencies to real versions.
# (Plain `npm publish` would NOT — never use it in this repo.)
$packages = @(
    "tenant-core",
    "tenant-express",
    "tenant-mongoose",
    "tenant-mongodb",
    "tenant-storage-mongodb",
    "tenant-storage-prisma",
    "tenant-prisma"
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

    # Skip a version that is already on npm (npm never allows re-publishing it).
    $manifest = Get-Content (Join-Path $pkgPath "package.json") -Raw | ConvertFrom-Json
    $name = $manifest.name
    $version = $manifest.version
    $existing = npm view "$name@$version" version 2>$null
    if ($existing -eq $version) {
        Write-Host "Skipping $name@$version -- this version is already on npm." -ForegroundColor Yellow
        Write-Host "   Run 'pnpm changeset version' first to bump the versions.`n" -ForegroundColor Yellow
        $failed += "$pkg (version $version already published)"
        continue
    }

    Write-Host "Publishing $name@$version ..." -ForegroundColor Cyan

    # npm accounts with 2FA need a fresh one-time password (6 digits, ~30 s) for EACH publish.
    $otp = Read-Host "   Enter the 6-digit code from your authenticator app (Enter = no 2FA)"

    Push-Location $pkgPath
    if ($otp) {
        $result = pnpm publish --access public --no-git-checks --otp $otp 2>&1
    } else {
        $result = pnpm publish --access public --no-git-checks 2>&1
    }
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

