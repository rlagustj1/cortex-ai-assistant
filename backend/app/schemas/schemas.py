from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


# Chat
class SelectedSource(BaseModel):
    id: int
    title: str
    source_type: str # recording / note

class ChatRequest(BaseModel):
    message: str
    selected_sources: Optional[List[SelectedSource]] = None


class ChatSourceInfo(BaseModel):
    title: str = ""
    source_type: str = ""


class ChatResponse(BaseModel):
    role: str
    content: str
    action: Optional[str] = None
    action_data: Optional[dict] = None
    sources: Optional[List[ChatSourceInfo]] = None


# Schedule
class ScheduleCreate(BaseModel):
    title: str
    date: str
    category: str = "general"
    description: str = ""


class ScheduleResponse(BaseModel):
    id: int
    title: str
    date: str
    category: str
    description: str
    d_day: Optional[int] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# Recording
class RecordingResponse(BaseModel):
    id: int
    original_name: str
    transcript: str
    summary: str
    key_points: str
    exam_points: str
    status: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class RecordingUpdate(BaseModel):
    original_name: str


# Note
class NoteCreate(BaseModel):
    title: str
    content: str
    source_type: str = "manual"
    source_id: Optional[int] = None


class NoteResponse(BaseModel):
    id: int
    title: str
    content: str
    pdf_path: str
    source_type: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class NoteUpdate(BaseModel):
    title: str


# Task
class TaskResponse(BaseModel):
    id: int
    task_type: str
    description: str
    status: str
    progress: int
    result: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# Knowledge Base (RAG)
class KnowledgeUploadRequest(BaseModel):
    title: str
    content: str


class KnowledgeSearchRequest(BaseModel):
    query: str
    top_k: int = 5


class KnowledgeDocResponse(BaseModel):
    doc_id: str
    title: str
    source_type: str
    source_id: str = ""
    chunk_count: int = 0


class KnowledgeSearchResult(BaseModel):
    text: str
    title: str
    source_type: str
    source_id: str = ""
    doc_id: str = ""
    score: float = 0.0
