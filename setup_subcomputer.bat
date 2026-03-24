@echo off
chcp 65001 > nul
echo ==========================================================
echo    Cortex AI Assistant - 서브컴 정밀 설치 스크립트 (V2)
echo ==========================================================
echo.

REM 파이썬 명령어 확인 (py / python 순서대로 테스트)
set PYTHON_CMD=python
py --version >nul 2>&1 && set PYTHON_CMD=py
echo [정보] '%PYTHON_CMD%' 명령어를 사용하여 진행합니다.

echo.
echo [1/4] 백엔드 가상환경(venv)을 생성합니다...
cd /d "%~dp0backend"
if exist .venv (
    echo [정보] 기존 .venv 폴더가 있어 삭제 후 다시 생성합니다.
    rmdir /s /q .venv
)
%PYTHON_CMD% -m venv .venv
if not exist .venv (
    echo [오류] 가상환경 생성에 실패했습니다. 파이썬이 설치되어 있는지 확인하세요!
    pause
    exit /b
)

echo.
echo [2/4] 파이썬 패키지를 설치합니다 (Chromadb, RAG, MCP 등)...
".venv\Scripts\python" -m pip install --upgrade pip
".venv\Scripts\pip" install -r requirements.txt

echo.
echo [3/4] 외부 도구(MCP 서버) 플러그인을 설치합니다...
echo [정보] 에러 방지를 위해 필요한 패키지만 선별 설치합니다.
call npm install -g @modelcontextprotocol/sdk
cd /d "%~dp0backend"
REM MCP 서버들은 npx로 직접 구동하도록 설계되어 있어 굳이 글로벌 설치 안해도 되나 
REM 캐시를 위해 npx 예방 실행을 해둡니다.
call npx -y @modelcontextprotocol/server-sqlite --help >nul 2>&1
call npx -y @modelcontextprotocol/server-filesystem --help >nul 2>&1

echo.
echo [4/4] 프론트엔드 Node.js 패키지를 설치합니다...
cd /d "%~dp0frontend"
if not exist node_modules (
    call npm install
) else (
    echo [정보] 이미 node_modules가 있어 건너뜁니다.
)

echo.
echo ==========================================================
echo 모든 정밀 설치가 완료되었습니다!
echo 이제 'start_cortex_server.bat' 파일을 실행해 보세요.
echo ==========================================================
pause
