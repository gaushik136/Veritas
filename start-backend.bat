@echo off
echo Starting VERITAS Backend...
cd /d "%~dp0backend"
if not exist ".venv\Scripts\python.exe" (
    echo Creating virtual environment...
    py -m venv .venv
    if errorlevel 1 exit /b 1
)
.venv\Scripts\python.exe -c "import fastapi, uvicorn, groq, av, pytesseract, sklearn" >nul 2>&1
if errorlevel 1 (
    echo Installing dependencies...
    .venv\Scripts\python.exe -m pip install -r requirements.txt
    if errorlevel 1 exit /b 1
)
echo.
echo VERITAS API: http://127.0.0.1:8000
echo Health check: http://127.0.0.1:8000/health
echo.
.venv\Scripts\python.exe start.py
