#!/usr/bin/env pwsh
# publish-all.ps1
# Run from the project root: .\publish-all.ps1
# Before: npm login, then `pnpm changeset version`, `pnpm install`, `pnpm build`
# 2FA on npm:
#   - Security key / passkey: press Enter at the code prompt. npm prints
#     "Authenticate your account at: https://www.npmjs.com/auth/cli/..." —
#     open it (or press ENTER when npm asks), approve with your security key,
#     and the publish continues.
#   - Authenticator app: type the 6-digit code.

$ErrorActionPreference = "Continue"
$Root = $PSScriptRoot

# Only packages that are already on npm are published: the REQUIRED packages (5),
# the PRISMA packages (2), the SQL adapters (3) and the AI package (beta) (see process.md §2).
# Keep this list, the root "release" script and the "ignore" list in
# .changeset/config.json in step: a package that depends on tenant-core must be
# republished whenever tenant-core gets a new minor version (0.x caret ranges).
# OPTIONAL / DELAYED packages are scaffolds — do NOT add them here until they
# have tests + verified docs. Order matters: tenant-core first.
# Uses `pnpm publish`, which rewrites "workspace:^" dependencies to real versions.
# (Plain `npm publish` would NOT — never use it in this repo.)
$packages = @(
    "tenant-core",
    "tenant-express",
    "tenant-mongoose",
    "tenant-storage-mongodb",
    "tenant-mongodb",
    "tenant-postgres",
    "tenant-mysql",
    "tenant-sqlserver",
    "tenant-storage-prisma",
    "tenant-prisma",
    "tenant-ai"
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

    # Each publish needs a fresh 2FA approval.
    $otp = Read-Host "   Authenticator app: type the 6-digit code. Security key: press Enter"
    if (-not $otp) {
        Write-Host "   npm will print a link. Open it and approve with your security key." -ForegroundColor Cyan
    }

    # npm refuses a pre-release (0.1.0-beta.x) without a tag. "latest" is what installs get today.
    $publishArgs = @("publish", "--access", "public", "--no-git-checks")
    if ($version -match "-") { $publishArgs += @("--tag", "latest") }
    if ($otp) { $publishArgs += @("--otp", $otp) }

    Push-Location $pkgPath
    # Output is NOT captured: npm must be able to show the security-key link and
    # read ENTER from this terminal. Capturing it hid the link and failed with EOTP.
    pnpm @publishArgs
    $exitCode = $LASTEXITCODE
    Pop-Location

    if ($exitCode -eq 0) {
        Write-Host "   OK: $pkg published successfully`n" -ForegroundColor Green
        $success += $pkg
        if ($version -match "-beta") {
            Write-Host "   Also move the beta tag: npm dist-tag add $name@$version beta`n" -ForegroundColor Cyan
        }
    } else {
        Write-Host "   FAILED: $pkg (see the npm output above)`n" -ForegroundColor Red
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

