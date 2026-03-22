@echo off
chcp 65001 > nul
echo ==========================================================
echo    Cortex AI Assistant 서버 가동 (외부 접속 모드)
echo ==========================================================
echo.

REM 현재 PC의 IPv4 주소 자동 감지
for /f "tokens=2 delims=:" %%i in ('ipconfig ^| findstr /c:"IPv4"') do set SERVER_IP=%%i
set SERVER_IP=%SERVER_IP: =%

echo [정보] 감지된 현재 서버의 IP 주소는 '%SERVER_IP%' 입니다.
echo (접속은 스마트폰 브라우저에서 http://%SERVER_IP%:3000 입력)
echo.

echo [1] FastAPI 백엔드 서버 시작...
start "Cortex Backend" cmd /k "cd /d %~dp0backend && .venv\Scripts\python -m uvicorn main:app --host 0.0.0.0 --port 8000"

timeout /t 3 > nul

echo [2] Next.js 프론트엔드 네트워크 설정 및 시작...
cd /d %~dp0frontend

REM 프론트엔드 환경 변수 주입 (외부 기기에서 백엔드로 접속할 주소)
echo NEXT_PUBLIC_API_URL=http://%SERVER_IP%:8000 > .env.local

REM 개발 모드로 실행 (실시간 변수 적용 및 빌드 없음)
start "Cortex Frontend" cmd /k "npm run dev -- -H 0.0.0.0 -p 3000"

echo.
echo ==========================================================
echo 모든 서버가 실행 중입니다. 검은 창들을 끄지 마세요!
echo ==========================================================
pause
