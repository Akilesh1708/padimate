@echo off
setlocal enabledelayedexpansion

:: ============================================================
::  PadiMate Stop Script
::  Stops only the Flask backend and Vite frontend processes
::  started by start-padimate.bat. Does not touch unrelated apps.
:: ============================================================

title PadiMate Stop
color 0C

echo.
echo ========================================
echo   PadiMate Stop Script
echo ========================================
echo.

:: ------------------------------------------------------------------
:: Stop Flask backend: python.exe processes running app.py
:: ------------------------------------------------------------------
echo Stopping Flask backend (python app.py)...
powershell -NoProfile -Command `
  "Get-CimInstance Win32_Process -Filter ""Name='python.exe'"" | `"
  "  Where-Object { $_.CommandLine -like '*app.py*' } | `"
  "  ForEach-Object { `"
  "    Write-Host '  Killing backend PID ' $_.ProcessId;`"
  "    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue`"
  "  }" >nul 2>&1

:: ------------------------------------------------------------------
:: Stop Vite frontend: node.exe processes running vite
:: ------------------------------------------------------------------
echo Stopping Vite frontend (node vite)...
powershell -NoProfile -Command `
  "Get-CimInstance Win32_Process -Filter ""Name='node.exe'"" | `"
  "  Where-Object { $_.CommandLine -like '*vite*' -or $_.CommandLine -like '*vite*' } | `"
  "  ForEach-Object { `"
  "    Write-Host '  Killing frontend PID ' $_.ProcessId;`"
  "    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue`"
  "  }" >nul 2>&1

:: Also stop any npm processes that may be lingering
echo Stopping lingering npm processes...
taskkill /F /IM npm.exe >nul 2>&1

timeout /t 2 >nul

echo.
echo [OK] PadiMate services stopped.
echo.
pause
