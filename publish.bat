@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo  ========================================
echo   workbench-embeds  publish + sync
echo  ========================================
echo   Runs only what is needed:
echo     - commit/push embeds if dirty or ahead
echo     - always: npm run sync:consumers
echo     - push consumer lockfiles if changed
echo  ----------------------------------------
echo.

where powershell.exe >nul 2>&1
if errorlevel 1 (
  echo [ERROR] powershell.exe not found in PATH.
  goto :fail
)

if not exist "%~dp0scripts\publish-and-sync.ps1" (
  echo [ERROR] missing scripts\publish-and-sync.ps1
  goto :fail
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\publish-and-sync.ps1" %*
set "ERR=%ERRORLEVEL%"

if not "%ERR%"=="0" goto :fail

echo.
echo [OK] done.
pause
exit /b 0

:fail
echo.
echo [FAIL] exit code %ERR%.
pause
exit /b %ERR%
