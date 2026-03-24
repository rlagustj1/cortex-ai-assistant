@echo off
setlocal enabledelayedexpansion
chcp 65001 > nul

echo ==========================================================
echo    Cortex AI Assistant Server Starting...
echo ==========================================================
echo.

set APP_DIR=%~dp0
if "%APP_DIR:~-1%"=="\" set APP_DIR=%APP_DIR:~0,-1%

REM Detect IPv4 Address
for /f "tokens=2 delims=:" %%i in ('ipconfig ^| findstr /c:"IPv4"') do (
    set IP=%%i
    set SERVER_IP=!IP: =!
)

echo [Info] Server IP: %SERVER_IP%
echo (Access from phone: http://%SERVER_IP%:3000)
echo.

echo [1] Starting FastAPI Backend...
start "Cortex Backend" cmd /k "cd /d "%APP_DIR%\backend" && "..\.venv\Scripts\python.exe" -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload"

timeout /t 3 > nul

echo [2] Starting Next.js Frontend...
pushd "%APP_DIR%\frontend"
echo NEXT_PUBLIC_API_URL=http://%SERVER_IP%:8000 > .env.local
start "Cortex Frontend" cmd /k "cd /d "%APP_DIR%\frontend" && npm run dev -- -H 0.0.0.0 -p 3000"
popd

timeout /t 5 > nul
start http://%SERVER_IP%:3000

echo.
echo ==========================================================
echo Servers are running. Do not close these windows!
echo ==========================================================
pause
