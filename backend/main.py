import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.websockets import WebSocket, WebSocketDisconnect
from contextlib import asynccontextmanager
from app.core.config import settings
from app.core.database import init_db
from app.api import chat, schedules, recordings, tasks, notes, knowledge
from app.services.task_queue import add_subscriber, remove_subscriber
from app.services.rag_service import init_chroma
from app.services.mcp_client import init_mcp_servers, mcp_manager


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    await init_db()
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    os.makedirs(settings.NOTES_DIR, exist_ok=True)
    # RAG: ChromaDB 초기화
    if settings.RAG_ENABLED:
        init_chroma()
        
    # MCP: 외부 툴 연동 서버 초기화
    await init_mcp_servers()
    
    print(f"[Cortex] {settings.PROJECT_NAME} Backend Started!")
    yield
    # Shutdown
    print("Shutting down...")
    await mcp_manager.shutdown()


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.API_VERSION,
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API Routes
app.include_router(chat.router)
app.include_router(schedules.router)
app.include_router(recordings.router)
app.include_router(tasks.router)
app.include_router(notes.router)
app.include_router(knowledge.router)


# WebSocket for real-time task updates
@app.websocket("/ws/tasks")
async def websocket_tasks(websocket: WebSocket):
    await websocket.accept()
    add_subscriber(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        remove_subscriber(websocket)


@app.get("/")
async def root():
    return {
        "name": settings.PROJECT_NAME,
        "version": settings.API_VERSION,
        "status": "running",
    }
