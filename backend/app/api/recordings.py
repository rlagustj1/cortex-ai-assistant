import os
import json
import uuid
from fastapi import APIRouter, UploadFile, File, Depends, BackgroundTasks, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.core.database import get_db
from app.core.config import settings
from app.models.models import Recording
from app.schemas.schemas import RecordingResponse, RecordingUpdate
from app.services.ai_service import summarize_transcript
from app.services.task_queue import create_task, update_task
from typing import List, Optional
import asyncio

router = APIRouter(prefix="/api/recordings", tags=["recordings"])


async def process_recording(recording_id: int, file_path: str, task_id: int, material_path: Optional[str] = None):
    """백그라운드에서 녹음 파일 처리 (및 보충 자료 분석)"""
    try:
        from app.core.database import async_session
        from app.services.material_parser import extract_text_from_material
        from app.services.ai_service import client
        
        update_task(task_id, status="running", progress=10)
        # 로컬 Whisper V3 Large로 음성 → 텍스트 (GPU 가속 활용)
        from app.services.local_ai_service import transcribe_with_local_whisper
        
        update_task(task_id, progress=20)
        
        # 보충 자료가 있다면 OCR/추출 병렬 진행
        material_text = ""
        if material_path and os.path.exists(material_path):
            with open(material_path, "rb") as mf:
                file_bytes = mf.read()
            material_text = await extract_text_from_material(file_bytes, os.path.basename(material_path), client)
            
        update_task(task_id, progress=40)
        
        # 전문 용어 보정을 위한 힌트 프롬프트
        initial_prompt = "이것은 수업 강의 녹음입니다. 생물, 아미노산, 단백질, 수학, 과학, 역사, 물리, 화학 등 학문적인 전문 용어가 자주 등장합니다."
        
        transcript_data = await transcribe_with_local_whisper(file_path, prompt=initial_prompt)
        
        # 전체 텍스트 합치기 (요약용)
        full_transcript = " ".join([seg["text"] for seg in transcript_data])

        update_task(task_id, progress=70)

        # GPT로 요약 (수업 자료 텍스트도 함께 전달)
        analysis = await summarize_transcript(full_transcript, material_text=material_text)

        update_task(task_id, progress=90)

        # DB 업데이트
        async with async_session() as db:
            result = await db.execute(select(Recording).where(Recording.id == recording_id))
            recording = result.scalar_one()
            recording.transcript = json.dumps(transcript_data, ensure_ascii=False)
            recording.material_text = material_text
            # 요약 텍스트와 추출된 구조화 그래프 합치기
            final_summary = analysis.get("summary", "")
            mermaid_code = analysis.get("mermaid_graph", "")
            if mermaid_code:
                mermaid_code = mermaid_code.strip().replace("```mermaid", "").replace("```", "").strip()
                final_summary += f"\n\n### 📊 수업 구조화 그래프\n```mermaid\n{mermaid_code}\n```"
                
            recording.summary = final_summary
            recording.key_points = json.dumps(analysis.get("key_points", []), ensure_ascii=False)
            recording.exam_points = json.dumps(analysis.get("exam_points", []), ensure_ascii=False)
            recording.status = "completed"
            await db.commit()

        # RAG: 요약본을 자동으로 벡터 DB에 임베딩
        try:
            from app.services.rag_service import add_document, generate_doc_id
            from app.core.config import settings as rag_settings
            if rag_settings.RAG_ENABLED and final_summary:
                doc_id = generate_doc_id("recording", recording_id)
                await add_document(
                    doc_id=doc_id,
                    text=final_summary,
                    metadata={
                        "title": recording.original_name,
                        "source_type": "recording",
                        "source_id": str(recording_id),
                    },
                )
                print(f"[RAG] Recording {recording_id} 임베딩 완료")
        except Exception as rag_err:
            print(f"[RAG] Recording 임베딩 실패 (무시): {rag_err}")

        update_task(task_id, status="completed", progress=100, result="녹음 분석이 완료되었습니다")

    except Exception as e:
        async with async_session() as db:
            result = await db.execute(select(Recording).where(Recording.id == recording_id))
            recording = result.scalar_one_or_none()
            if recording:
                recording.status = "failed"
                await db.commit()
        update_task(task_id, status="failed", result=f"처리 실패: {str(e)}")


@router.post("/upload", response_model=RecordingResponse)
async def upload_recording(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    material_file: Optional[UploadFile] = File(None),
    db: AsyncSession = Depends(get_db),
):
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)

    filename = f"{uuid.uuid4()}_{file.filename}"
    file_path = os.path.join(settings.UPLOAD_DIR, filename)

    content = await file.read()
    with open(file_path, "wb") as f:
        f.write(content)
        
    material_path = None
    if material_file:
        material_filename = f"mat_{uuid.uuid4()}_{material_file.filename}"
        material_path = os.path.join(settings.UPLOAD_DIR, material_filename)
        mat_content = await material_file.read()
        with open(material_path, "wb") as mf:
            mf.write(mat_content)

    recording = Recording(
        filename=filename,
        original_name=file.filename,
        material_text="",
        status="processing",
    )
    db.add(recording)
    await db.commit()
    await db.refresh(recording)

    task_id = create_task("recording_analysis", f"녹음 분석 중: {file.filename}")

    background_tasks.add_task(process_recording, recording.id, file_path, task_id, material_path)

    return RecordingResponse(
        id=recording.id,
        original_name=recording.original_name,
        transcript="",
        summary="",
        key_points="",
        exam_points="",
        status="processing",
        created_at=recording.created_at,
    )


@router.get("", response_model=List[RecordingResponse])
async def get_recordings(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Recording).order_by(Recording.created_at.desc()))
    recordings = result.scalars().all()
    return [
        RecordingResponse(
            id=r.id,
            original_name=r.original_name,
            transcript=r.transcript or "",
            summary=r.summary or "",
            key_points=r.key_points or "",
            exam_points=r.exam_points or "",
            status=r.status,
            created_at=r.created_at,
        )
        for r in recordings
    ]


@router.get("/{recording_id}", response_model=RecordingResponse)
async def get_recording(recording_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Recording).where(Recording.id == recording_id))
    r = result.scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="녹음을 찾을 수 없습니다")
    return RecordingResponse(
        id=r.id,
        original_name=r.original_name,
        transcript=r.transcript or "",
        summary=r.summary or "",
        key_points=r.key_points or "",
        exam_points=r.exam_points or "",
        status=r.status,
        created_at=r.created_at,
    )


@router.get("/audio/{recording_id}")
async def get_recording_audio(recording_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Recording).where(Recording.id == recording_id))
    r = result.scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="녹음을 찾을 수 없습니다")
    
    file_path = os.path.join(settings.UPLOAD_DIR, r.filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="파일이 존재하지 않습니다")
        
    return FileResponse(file_path)


@router.patch("/{recording_id}", response_model=RecordingResponse)
async def update_recording(recording_id: int, req: RecordingUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Recording).where(Recording.id == recording_id))
    r = result.scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="녹음을 찾을 수 없습니다")
    
    old_name = r.original_name
    r.original_name = req.original_name
    
    # RAG: 벡터 DB의 제목 메타데이터도 업데이트
    try:
        from app.services.rag_service import update_document_metadata, generate_doc_id, add_document
        from app.core.config import settings as rag_settings
        from app.models.models import Note
        
        if rag_settings.RAG_ENABLED:
            doc_id = generate_doc_id("recording", r.id)
            await update_document_metadata(doc_id, {"title": r.original_name})
            
            # 연관된 노션/학습 노트 내용도 함께 업데이트 시도 (AI 인식 일관성 유지)
            note_result = await db.execute(
                select(Note).where(Note.source_type == "recording", Note.source_id == r.id)
            )
            notes = note_result.scalars().all()
            for note in notes:
                # 노트 제목 업데이트
                old_note_title = note.title
                new_note_title = note.title.replace(old_name, req.original_name)
                note.title = new_note_title
                
                # 노트 내용(첫 줄) 업데이트
                content_lines = note.content.split("\n")
                if content_lines and content_lines[0].startswith("# 📝"):
                    content_lines[0] = f"# 📝 {new_note_title}"
                    note.content = "\n".join(content_lines)
                
                # 노트 RAG 업데이트 (내용이 바뀌었으므로 재임베딩)
                note_doc_id = generate_doc_id("note", note.id)
                await add_document(
                    doc_id=note_doc_id,
                    text=note.content,
                    metadata={
                        "title": note.title,
                        "source_type": "note",
                        "source_id": str(note.id),
                    },
                )
                db.add(note) # 변경사항 명시적 추가
                print(f"[RAG] Linked Note {note.id} synced with recording title")
                
    except Exception as rag_err:
        print(f"[RAG] Recording/Note 메타데이터 업데이트 실패: {rag_err}")

    db.add(r) # 변경사항 명시적 추가
    await db.commit()
    await db.refresh(r)
    return RecordingResponse(
        id=r.id,
        original_name=r.original_name,
        transcript=r.transcript or "",
        summary=r.summary or "",
        key_points=r.key_points or "",
        exam_points=r.exam_points or "",
        status=r.status,
        created_at=r.created_at,
    )


@router.delete("/{recording_id}")
async def delete_recording(recording_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Recording).where(Recording.id == recording_id))
    r = result.scalar_one_or_none()
    if not r:
        raise HTTPException(status_code=404, detail="녹음을 찾을 수 없습니다")
    
    # 파일삭제
    file_path = os.path.join(settings.UPLOAD_DIR, r.filename)
    if os.path.exists(file_path):
        try:
            os.remove(file_path)
        except Exception as e:
            print(f"파일 삭제 실패: {e}")

    await db.delete(r)
    await db.commit()
    return {"message": "삭제 완료"}
