@echo off
setlocal EnableExtensions
rem ============================================================================
rem Permanent Preview database inspection (READ-ONLY) for the Meta integration.
rem
rem Why this file exists:
rem   PowerShell strips the `--` separator when it forwards arguments to npm's
rem   vercel.ps1 shim, so `vercel env run` never receives the command separator
rem   and fails with "No command provided" (verified 2026-12-19 against Vercel
rem   CLI 66.5.0: parseRunArgs requires a literal `--`). cmd.exe does not strip
rem   `--`, so running the vercel call from a batch file is immune.
rem
rem Usage (from any shell, any working directory):
rem   scripts\preview-db-check.cmd
rem
rem What it does:
rem   1. Injects the branch-scoped Preview environment via the Vercel CLI:
rem        vercel env run -e preview --git-branch meta/instagram-integration -- ...
rem      (branch-specific variables override same-name Preview variables;
rem       source: vercel.com/docs/environment-variables)
rem   2. Runs scripts\preview-db-check.mjs, which verifies the database identity
rem      (expected Neon endpoint ep-silent-hall-bigyb3f0) BEFORE connecting,
rem      then reports migration versions, pending migrations, missing
rem      tables/indexes and orphaned versions. Read-only; never prints
rem      credentials; never runs migrations.
rem
rem Exit codes: 0 clean | 1 pending/missing | 2 usage | 3 identity mismatch | 4 connectivity
rem ============================================================================

rem Run from the repository root so the Vercel CLI finds .vercel\project.json
rem no matter which directory or shell the caller used.
cd /d "%~dp0.."

where vercel >nul 2>nul
if errorlevel 1 (
  echo ERROR: the Vercel CLI was not found on PATH. Install it with: npm install -g vercel
  exit /b 2
)
where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: node was not found on PATH. Install Node.js 20+ and retry.
  exit /b 2
)

rem `call` guarantees control returns to this batch with ERRORLEVEL set, even
rem though the npm vercel entry is itself a batch file (vercel.cmd).
call vercel env run -e preview --git-branch meta/instagram-integration -- node "%~dp0preview-db-check.mjs"
set "RC=%ERRORLEVEL%"

if not "%RC%"=="0" (
  echo.
  echo preview-db-check exited with code %RC%:
  if "%RC%"=="1" echo   Connected, but migrations are pending or tables/indexes are missing - see the lines above.
  if "%RC%"=="2" echo   DATABASE_URL was missing or unusable - the Vercel CLI did not inject it. Check login: vercel whoami
  if "%RC%"=="3" echo   Identity mismatch - this is NOT the expected Preview Neon branch. STOPPING; do not migrate.
  if "%RC%"=="4" echo   Connectivity failure - check network access to the Neon endpoint. Nothing was written.
)
exit /b %RC%
