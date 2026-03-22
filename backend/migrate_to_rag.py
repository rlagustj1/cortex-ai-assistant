"""
기존 녹음 분석 결과 및 노트 데이터를 RAG 벡터 DB로 마이그레이션하는 스크립트
사용법: cd backend && python migrate_to_rag.py
"""
import asyncio
import sys
import os

# 프로젝트 루트를 Python 경로에 추가
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from dotenv import load_dotenv
load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))

from app.core.config import settings
from app.core.database import async_session
from app.models.models import Recording, Note
from app.services.rag_service import init_chroma, add_document, generate_doc_id
from sqlalchemy import select


async def migrate():
    print("=" * 50)
    print("📦 RAG 벡터 DB 마이그레이션 시작")
    print("=" * 50)

    # ChromaDB 초기화
    init_chroma()

    indexed = 0
    skipped = 0

    async with async_session() as db:
        # 1. 완료된 녹음 마이그레이션
        result = await db.execute(
            select(Recording).where(Recording.status == "completed")
        )
        recordings = result.scalars().all()
        print(f"\n🎙️ 완료된 녹음: {len(recordings)}개 발견")

        for rec in recordings:
            text = rec.summary or ""
            if not text.strip():
                print(f"  ⏭️ 건너뜀 (빈 요약): Recording #{rec.id} - {rec.original_name}")
                skipped += 1
                continue

            doc_id = generate_doc_id("recording", rec.id)
            chunk_count = await add_document(
                doc_id=doc_id,
                text=text,
                metadata={
                    "title": rec.original_name,
                    "source_type": "recording",
                    "source_id": str(rec.id),
                },
            )
            print(f"  ✅ Recording #{rec.id} - {rec.original_name} ({chunk_count} chunks)")
            indexed += 1

        # 2. 노트 마이그레이션
        result = await db.execute(select(Note))
        notes = result.scalars().all()
        print(f"\n📝 노트: {len(notes)}개 발견")

        for note in notes:
            if not note.content.strip():
                print(f"  ⏭️ 건너뜀 (빈 내용): Note #{note.id} - {note.title}")
                skipped += 1
                continue

            doc_id = generate_doc_id("note", note.id)
            chunk_count = await add_document(
                doc_id=doc_id,
                text=note.content,
                metadata={
                    "title": note.title,
                    "source_type": "note",
                    "source_id": str(note.id),
                },
            )
            print(f"  ✅ Note #{note.id} - {note.title} ({chunk_count} chunks)")
            indexed += 1

    print(f"\n{'=' * 50}")
    print(f"✅ 마이그레이션 완료!")
    print(f"   인덱싱: {indexed}개 | 건너뜀: {skipped}개")
    print(f"{'=' * 50}")


if __name__ == "__main__":
    asyncio.run(migrate())
