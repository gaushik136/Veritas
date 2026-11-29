@echo off
echo Starting VERITAS Frontend...
cd /d "%~dp0frontend"
if not exist "node_modules\.bin\vite.cmd" (
    echo Installing dependencies...
    call npm ci
    if errorlevel 1 exit /b 1
)
echo.
echo VERITAS UI: http://localhost:5173
echo.
call npm run dev
