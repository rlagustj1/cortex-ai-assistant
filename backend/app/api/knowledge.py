"""
Knowledge Base API - 지식 베이스 관리 엔드포인트
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.core.database import get_db
from app.models.models import Recording, Note
from app.schemas.schemas import (
    KnowledgeUploadRequest,
    KnowledgeSearchRequest,
    KnowledgeDocResponse,
    KnowledgeSearchResult,
)
from app.services.rag_service import (
    add_document,
    search_similar,
    delete_document,
    get_all_documents,
    generate_doc_id,
)
from typing import List
import uuid

router = APIRouter(prefix="/api/knowledge", tags=["knowledge"])


@router.get("", response_model=List[KnowledgeDocResponse])
async def list_documents():
    """저장된 지식 베이스 문서 목록 조회"""
    docs = get_all_documents()
    return [KnowledgeDocResponse(**d) for d in docs]


@router.post("/upload", response_model=KnowledgeDocResponse)
async def upload_document(req: KnowledgeUploadRequest):
    """텍스트를 지식 베이스에 수동 업로드"""
    if not req.content.strip():
        raise HTTPException(status_code=400, detail="내용이 비어있습니다.")

    doc_id = f"manual_{uuid.uuid4().hex[:8]}"

    chunk_count = await add_document(
        doc_id=doc_id,
        text=req.content,
        metadata={
            "title": req.title,
            "source_type": "manual",
            "source_id": "",
        },
    )

    return KnowledgeDocResponse(
        doc_id=doc_id,
        title=req.title,
        source_type="manual",
        source_id="",
        chunk_count=chunk_count,
    )


@router.delete("/{doc_id}")
async def remove_document(doc_id: str):
    """특정 문서를 지식 베이스에서 삭제"""
    await delete_document(doc_id)
    return {"message": f"문서 '{doc_id}'가 삭제되었습니다."}


@router.post("/search", response_model=List[KnowledgeSearchResult])
async def search_knowledge(req: KnowledgeSearchRequest):
    """지식 베이스에서 유사 문서 검색 (디버깅/테스트용)"""
    results = await search_similar(req.query, top_k=req.top_k)
    return [KnowledgeSearchResult(**r) for r in results]


@router.post("/reindex")
async def reindex_all(db: AsyncSession = Depends(get_db)):
    """기존 녹음 분석 결과 및 노트를 전부 재인덱싱"""
    indexed_count = 0

    # 1. 완료된 녹음 재인덱싱
    result = await db.execute(
        select(Recording).where(Recording.status == "completed")
    )
    recordings = result.scalars().all()

    for rec in recordings:
        text = rec.summary or ""
        if not text.strip():
            continue
        doc_id = generate_doc_id("recording", rec.id)
        await add_document(
            doc_id=doc_id,
            text=text,
            metadata={
                "title": rec.original_name,
                "source_type": "recording",
                "source_id": str(rec.id),
            },
        )
        indexed_count += 1

    # 2. 노트 재인덱싱
    result = await db.execute(select(Note))
    notes = result.scalars().all()

    for note in notes:
        if not note.content.strip():
            continue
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
        indexed_count += 1

    return {
        "message": f"재인덱싱 완료: {indexed_count}개 문서 처리됨",
        "recordings": len(recordings),
        "notes": len(notes),
    }
