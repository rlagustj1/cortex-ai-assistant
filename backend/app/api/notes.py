from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.core.database import get_db
from app.models.models import Note, Recording
from app.schemas.schemas import NoteResponse, NoteUpdate
from app.services.ai_service import generate_note_content
from app.core.config import settings
from typing import List

router = APIRouter(prefix="/api/notes", tags=["notes"])


@router.get("", response_model=List[NoteResponse])
async def get_notes(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Note).order_by(Note.created_at.desc()))
    notes = result.scalars().all()
    return notes


@router.get("/{note_id}", response_model=NoteResponse)
async def get_note(note_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Note).where(Note.id == note_id))
    note = result.scalar_one_or_none()
    if not note:
        raise HTTPException(status_code=404, detail="노트를 찾을 수 없습니다.")
    return note


@router.post("/generate/{recording_id}", response_model=NoteResponse)
async def generate_note(recording_id: int, db: AsyncSession = Depends(get_db)):
    # 1. Get Recording
    result = await db.execute(select(Recording).where(Recording.id == recording_id))
    recording = result.scalar_one_or_none()
    
    if not recording:
        raise HTTPException(status_code=404, detail="녹음을 찾을 수 없습니다.")
    if recording.status != "completed":
        raise HTTPException(status_code=400, detail="녹음 분석이 아직 완료되지 않았습니다.")
        
    # 2. Text Source
    text_source = recording.summary
    if not text_source and recording.transcript:
        text_source = recording.transcript
        
    if not text_source:
         raise HTTPException(status_code=400, detail="노트를 생성할 내용이 없습니다.")

    # 3. Request AI to generate note
    note_title = f"{recording.original_name} 수업 노트"
    content = await generate_note_content(text_source, title=note_title)
    
    # 4. Save Note
    note = Note(
        title=note_title,
        content=content,
        source_type="recording",
        source_id=recording.id
    )
    db.add(note)
    await db.commit()
    await db.refresh(note)

    # RAG: 노트 내용을 자동으로 벡터 DB에 임베딩
    try:
        from app.services.rag_service import add_document, generate_doc_id
        from app.core.config import settings as rag_settings
        if rag_settings.RAG_ENABLED:
            doc_id = generate_doc_id("note", note.id)
            await add_document(
                doc_id=doc_id,
                text=content,
                metadata={
                    "title": note_title,
                    "source_type": "note",
                    "source_id": str(note.id),
                },
            )
            print(f"[RAG] Note {note.id} 임베딩 완료")
    except Exception as rag_err:
        print(f"[RAG] Note 임베딩 실패 (무시): {rag_err}")

    return note


@router.patch("/{note_id}", response_model=NoteResponse)
async def update_note(note_id: int, req: NoteUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Note).where(Note.id == note_id))
    note = result.scalar_one_or_none()
    if not note:
        raise HTTPException(status_code=404, detail="노트를 찾을 수 없습니다.")
    
    old_title = note.title
    note.title = req.title
    
    # 노트 내용(content)의 첫 줄이 제목일 경우 함께 업데이트
    content_lines = note.content.split("\n")
    if content_lines and content_lines[0].startswith("# 📝"):
        content_lines[0] = f"# 📝 {req.title}"
        note.content = "\n".join(content_lines)

    await db.commit()
    await db.refresh(note)

    # RAG: 벡터 DB의 내용과 제목 메타데이터 모두 업데이트 (내용이 바뀌었으므로 add_document 호출)
    try:
        from app.services.rag_service import add_document, generate_doc_id
        from app.core.config import settings as rag_settings
        if rag_settings.RAG_ENABLED:
            doc_id = generate_doc_id("note", note.id)
            await add_document(
                doc_id=doc_id,
                text=note.content,
                metadata={
                    "title": note.title,
                    "source_type": "note",
                    "source_id": str(note.id),
                },
            )
            print(f"[RAG] Note {note.id} 내용 및 메타데이터 업데이트 완료")
    except Exception as rag_err:
        print(f"[RAG] Note 업데이트 실패: {rag_err}")

    return note


@router.delete("/{note_id}")
async def delete_note(note_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Note).where(Note.id == note_id))
    note = result.scalar_one_or_none()
    if not note:
        raise HTTPException(status_code=404, detail="노트를 찾을 수 없습니다.")
        
    await db.delete(note)
    await db.commit()
    return {"message": "노트 삭제 완료"}

from pydantic import BaseModel

class NotionExportRequest(BaseModel):
    api_key: str = ""
    database_id: str = ""

@router.post("/{note_id}/export/notion")
async def export_note_to_notion_api(note_id: int, req: NotionExportRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Note).where(Note.id == note_id))
    note = result.scalar_one_or_none()
    if not note:
        raise HTTPException(status_code=404, detail="노트를 찾을 수 없습니다.")
        
    api_key = req.api_key or settings.NOTION_API_KEY
    target_id = req.database_id or settings.NOTION_DEFAULT_PARENT_PAGE_ID
    
    if not api_key or not target_id:
        raise HTTPException(status_code=400, detail="Notion API Key와 목표 ID(데이터베이스 또는 페이지)가 설정되지 않았습니다.")
    
    # If the default env ID is used and the client didn't specify a DB, assume it's a page based on the variable name.
    is_page = not req.database_id and bool(settings.NOTION_DEFAULT_PARENT_PAGE_ID)
    
    try:
        from app.services.notion_service import export_note_to_notion
        url = await export_note_to_notion(api_key, target_id, note.title, note.content, is_page=is_page)
        return {"message": "노트를 성공적으로 내보냈습니다.", "url": url}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Notion 내보내기 실패: {str(e)}")
