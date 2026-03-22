"""
MCP (Model Context Protocol) Client Manager
- 외부 MCP 서버 리소스(stdio) 라이프사이클 관리
- 서버별 도구(Tool) 목록을 OpenAI Function Schema 형식으로 변환 추상화
- 도구 실행 요청 (Tool Call) 중계
"""
import asyncio
import os
import json
from typing import Dict, Any, List, Optional
from contextlib import AsyncExitStack

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from mcp.types import CallToolResult

from app.core.config import settings


class MCPManager:
    def __init__(self):
        self._servers: Dict[str, dict] = {}
        self._exit_stack = AsyncExitStack()
        self._lock = asyncio.Lock()

    async def connect_server(self, name: str, command: str, args: list[str], env: dict = None):
        """MCP stdio 서버를 실행하고 연결 세션을 유지합니다."""
        server_params = StdioServerParameters(
            command=command,
            args=args,
            env=env
        )
        
        # stdio_client와 ClientSession은 비동기 컨텍스트로서 유지되어야 하므로 ExitStack 에 등록
        transport = await self._exit_stack.enter_async_context(stdio_client(server_params))
        read, write = transport
        
        session = await self._exit_stack.enter_async_context(ClientSession(read, write))
        await session.initialize()
        
        async with self._lock:
            self._servers[name] = {
                "session": session,
                "params": server_params
            }
        print(f"[MCP] Connected to server: {name}")

    async def shutdown(self):
        """서버 연결 종료"""
        await self._exit_stack.aclose()
        async with self._lock:
            self._servers.clear()
        print("[MCP] Shutdown completed")

    async def get_all_tools(self) -> List[Dict[str, Any]]:
        """
        연결된 모든 서버의 도구 목록을 조회하여,
        OpenAI의 tools (Function Calling) 파라미터 규격에 맞게 변환하여 반환합니다.
        """
        tools = []
        
        # 1. 내부 일정 추가 도구 (Built-in)
        # 기존 프롬프트 기반 Action을 안정적인 Function Calling으로 대체
        tools.append({
            "type": "function",
            "function": {
                "name": "cortex__add_schedule",
                "description": "사용자의 일정(시험, 발표, 과제, 스터디 등)을 추가합니다.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "title": {
                            "type": "string",
                            "description": "일정 제목 (예: 물리 수행평가)"
                        },
                        "date": {
                            "type": "string",
                            "description": "일정 날짜 (YYYY-MM-DD 형식. 예: 2026-04-20)"
                        },
                        "category": {
                            "type": "string",
                            "description": "카테고리 (예: general, exam, homework 등)"
                        }
                    },
                    "required": ["title", "date", "category"]
                }
            }
        })
        
        # 실시간 웹 검색 도구 (Built-in)
        tools.append({
            "type": "function",
            "function": {
                "name": "cortex__web_search",
                "description": "과거 데이터로 알 수 없는 최신 정보, 오늘 날씨, 뉴스 등이 필요할 때 인터넷을 실시간으로 검색합니다.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "query": {
                            "type": "string",
                            "description": "검색할 키워드나 문장 (예: '오늘 서울 날씨', '2025년 프로야구 우승팀')"
                        }
                    },
                    "required": ["query"]
                }
            }
        })
        
        # 2. 외부 MCP 서버 도구들
        async with self._lock:
            for server_name, server_data in self._servers.items():
                try:
                    session: ClientSession = server_data["session"]
                    response = await session.list_tools()
                    for t in response.tools:
                        tools.append({
                            "type": "function",
                            "function": {
                                # 서버 간 이름 충돌 방지를 위해 서버 이름을 Prefix로 사용
                                "name": f"{server_name}__{t.name}",
                                "description": t.description or "",
                                "parameters": t.inputSchema
                            }
                        })
                except Exception as e:
                    print(f"[MCP] Error listing tools for {server_name}: {e}")
                    
        return tools

    async def call_tool(self, tool_call_name: str, arguments: dict) -> str:
        """
        주어진 도구를 실행하고 결과를 문자열로 반환합니다.
        """
        if "__" not in tool_call_name:
            return f"Error: Invalid tool name format '{tool_call_name}'"
            
        server_name, actual_tool_name = tool_call_name.split("__", 1)
        
        # 1. 내부 Built-in 기능 (일정 추가)
        if server_name == "cortex":
            if actual_tool_name == "add_schedule":
                from app.core.database import async_session
                from app.models.models import Schedule
                async with async_session() as db:
                    schedule = Schedule(
                        title=arguments.get("title", "새 일정"),
                        date=arguments.get("date", ""),
                        category=arguments.get("category", "general"),
                    )
                    db.add(schedule)
                    await db.commit()
                return "일정이 성공적으로 데이터베이스에 추가되었습니다."
            elif actual_tool_name == "web_search":
                try:
                    import asyncio
                    import requests
                    from bs4 import BeautifulSoup

                    query = arguments.get("query", "")
                    print(f"[*] 웹/네이버 검색 툴 가동: {query}")
                    
                    def do_naver_search():
                        headers = {"User-Agent": "Mozilla/5.0"}
                        url = f"https://search.naver.com/search.naver?query={query}"
                        res = requests.get(url, headers=headers)
                        soup = BeautifulSoup(res.text, "html.parser")
                        
                        # 1. 날씨 정보 박스 체크
                        weather_status = soup.select_one(".status_wrap")
                        weather_temp = soup.select_one(".temperature_text")
                        if weather_status and weather_temp:
                            return f"[네이버 날씨 통합검색]\n온도: {weather_temp.text.strip()}\n상태: {weather_status.text.strip()}"
                        
                        # 2. 일반 지식/뉴스/글 수집
                        snippets = soup.select(".api_txt_lines")
                        if snippets:
                            texts = [el.text.strip() for el in snippets[:5]]
                            return "[네이버 통합검색 결과 요약]\n\n" + "\n\n".join(texts)
                            
                        return "검색 결과가 없거나 파싱할 수 없습니다."
                        
                    results = await asyncio.to_thread(do_naver_search)
                    return results

                except Exception as e:
                    import traceback
                    print(f"[!] 웹 검색 실패: {e}\n{traceback.format_exc()}")
                    return f"웹 검색 중 오류가 발생했습니다: {str(e)}"
            return f"Error: Unknown built-in tool '{actual_tool_name}'"

        # 2. 외부 MCP 서버 도구 호출
        async with self._lock:
            if server_name not in self._servers:
                return f"Error: MCP server not found: {server_name}"
            session: ClientSession = self._servers[server_name]["session"]
            
        try:
            result: CallToolResult = await session.call_tool(
                actual_tool_name,
                arguments=arguments
            )
            
            if result.isError:
                error_msg = getattr(result, 'content', str(result))
                return f"Tool Execution Error: {error_msg}"
                
            # 여러 개의 텍스트 블록이 올 수 있으므로 모두 합친다
            texts = []
            for block in result.content:
                if block.type == "text":
                    texts.append(block.text)
            return "\n".join(texts)
            
        except Exception as e:
            return f"Error executing tool {tool_call_name}: {str(e)}"


# 싱글톤 인스턴스
mcp_manager = MCPManager()


async def init_mcp_servers():
    """
    FastAPI 시작 시 연결할 외부 MCP 서버들을 정의합니다.
    """
    # Windows 환경 지원을 위해 npm 명령어 확인
    npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
    npx_cmd = "npx.cmd" if os.name == "nt" else "npx"
    environ = os.environ.copy()
    
    # 1. SQLite MCP 서버 (cortex.db 분석 및 조작용)
    try:
        db_path = os.path.abspath(os.path.join(settings.CHROMA_DB_DIR, "..", "cortex.db"))
        await mcp_manager.connect_server(
            name="sqlite",
            command=npx_cmd,
            args=["-y", "@modelcontextprotocol/server-sqlite", db_path],
            env=environ
        )
    except Exception as e:
        print(f"[MCP] Failed to init sqlite server: {e}")

    # 2. FileSystem MCP 서버 (프로젝트 전체 폴더 구조 및 코드 읽기용)
    try:
        root_path = os.path.abspath(os.path.join(settings.CHROMA_DB_DIR, "..", ".."))
        await mcp_manager.connect_server(
            name="fs",
            command=npx_cmd,
            args=["-y", "@modelcontextprotocol/server-filesystem", root_path],
            env=environ
        )
    except Exception as e:
        print(f"[MCP] Failed to init filesystem server: {e}")

