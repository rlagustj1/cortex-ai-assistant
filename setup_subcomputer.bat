@echo off
chcp 65001 > nul
echo ==========================================================
echo    Cortex AI Assistant - 서브컴퓨터 자동 설치 스크립트
echo ==========================================================
echo.
echo [경고] 서브컴퓨터에는 Python 3.10 이상과 Node.js가 설치되어 있어야 합니다.
echo 시작하려면 아무 키나 누르세요...
pause > nul
echo.

echo [1/4] 백엔드 가상환경(venv)을 생성합니다...
cd /d %~dp0backend
python -m venv .venv

echo.
echo [2/4] 파이썬 패키지를 설치합니다 (Chromadb, RAG, MCP 등)...
.venv\Scripts\pip install --upgrade pip
.venv\Scripts\pip install -r requirements.txt

echo.
echo [3/4] 외부 도구(MCP 서버) 플러그인을 글로벌 설치합니다...
call npm install -g @modelcontextprotocol/server-sqlite @modelcontextprotocol/server-filesystem

echo.
echo [4/4] 프론트엔드 Node.js 패키지를 설치합니다...
cd /d %~dp0frontend
call npm install

echo.
echo ==========================================================
echo 모든 설치가 완료되었습니다!
echo 이제 'start_cortex_server.bat' 파일을 실행하면 서버가 켜집니다.
echo ==========================================================
pause
