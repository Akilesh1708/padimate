@echo off
setlocal enabledelayedexpansion

:: ============================================================
::  PadiMate Startup Script
::  Automatically starts Flask backend + Vite frontend
::  Works regardless of the current directory when launched.
:: ============================================================

:: Determine the folder where this script is located (project root)
set "SCRIPT_DIR=%~dp0"
set "PROJECT_ROOT=%SCRIPT_DIR%"

set "BACKEND_DIR=%PROJECT_ROOT%backend"
set "FRONTEND_DIR=%PROJECT_ROOT%frontend"

title PadiMate Startup
color 0A

echo.
echo ========================================
echo   PadiMate Startup Script
echo ========================================
echo.

:: ------------------------------------------------------------------
:: 1. Validate project folders exist
:: ------------------------------------------------------------------
if not exist "%BACKEND_DIR%\app.py" (
    echo ERROR: Backend not found at %BACKEND_DIR%
    echo       Expected file: %BACKEND_DIR%\app.py
    echo.
    echo Make sure this script is inside the Padimate project folder.
    pause
    exit /b 1
)

if not exist "%FRONTEND_DIR%\package.json" (
    echo ERROR: Frontend not found at %FRONTEND_DIR%
    echo       Expected file: %FRONTEND_DIR%\package.json
    echo.
    echo Make sure this script is inside the Padimate project folder.
    pause
    exit /b 1
)

echo [OK] Project root : %PROJECT_ROOT%
echo [OK] Backend      : %BACKEND_DIR%
echo [OK] Frontend     : %FRONTEND_DIR%
echo.

:: ------------------------------------------------------------------
:: 2. Check required tools are available
:: ------------------------------------------------------------------
where python >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python not found in PATH. Please install Python and try again.
    pause
    exit /b 1
)
echo [OK] Python found

where npm >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js / npm not found in PATH. Please install Node.js and try again.
    pause
    exit /b 1
)
echo [OK] npm found
echo.

:: ------------------------------------------------------------------
:: 3. Check backend Python dependencies
:: ------------------------------------------------------------------
echo Checking backend dependencies...
python -c "import flask; import flask_cors; import dotenv; import pypdf; import docx" >nul 2>&1
if errorlevel 1 (
    echo WARNING: Some Python dependencies appear to be missing.
    echo          Install them with:  pip install -r "%BACKEND_DIR%\requirements.txt"
    echo          Continuing anyway...
) else (
    echo [OK] Backend Python dependencies found
)
echo.

:: ------------------------------------------------------------------
:: 4. Start Flask backend in a new terminal window
:: ------------------------------------------------------------------
echo Starting Flask backend...
start "Padimate Backend" cmd /c "cd /d ""%BACKEND_DIR%"" && python app.py"

:: ------------------------------------------------------------------
:: 5. Wait for backend to become ready (poll health endpoint)
:: ------------------------------------------------------------------
echo Waiting for backend to start at http://127.0.0.1:5000 ...
set /a attempts=0
:wait_backend
powershell -NoProfile -Command "try { Invoke-RestMethod -Uri 'http://127.0.0.1:5000/api/health' -Method Get -TimeoutSec 3 -ErrorAction Stop | Out-Null; exit 0 } catch { exit 1 }" >nul 2>&1
if errorlevel 1 (
    set /a attempts+=1
    if %attempts% leq 40 (
        timeout /t 1 >nul
        goto wait_backend
    ) else (
        echo WARNING: Backend did not respond within 40 seconds.
        echo          It may still be starting. Check the backend window for errors.
    )
) else (
    echo [OK] Backend is running at http://127.0.0.1:5000
)
echo.

:: ------------------------------------------------------------------
:: 6. Start Vite frontend in a new terminal window
:: ------------------------------------------------------------------
echo Starting Vite frontend...
start "Padimate Frontend" cmd /c "cd /d ""%FRONTEND_DIR%"" && npm run dev"

:: Give Vite a moment to initialize
timeout /t 4 >nul

:: ------------------------------------------------------------------
:: 7. Open the application in the browser
:: ------------------------------------------------------------------
echo Opening browser...
start http://localhost:5173/

echo.
echo ========================================
echo   PadiMate is starting up!
echo ========================================
echo Backend : http://127.0.0.1:5000
echo Frontend: http://localhost:5173
echo.
echo Keep both terminal windows open while using the app.
echo Run stop-padimate.bat to shut down both services.
echo.
pause
