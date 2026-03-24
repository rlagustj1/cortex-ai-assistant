from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.core.database import get_db
from app.models.models import ChatMessage
from app.schemas.schemas import ChatRequest, ChatResponse
from app.services.ai_service import chat_with_ai

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
async def send_message(req: ChatRequest, db: AsyncSession = Depends(get_db)):
    # 채팅 기록 가져오기
    result = await db.execute(
        select(ChatMessage).order_by(ChatMessage.timestamp.desc()).limit(20)
    )
    history_records = result.scalars().all()
    history = [{"role": m.role, "content": m.content} for m in reversed(history_records)]

    # 사용자 메시지 저장
    user_msg = ChatMessage(role="user", content=req.message)
    db.add(user_msg)
    await db.commit()

    # AI 응답 생성
    selected_sources = [s.model_dump() for s in req.selected_sources] if req.selected_sources else None
    ai_response = await chat_with_ai(req.message, history, selected_sources)

    # AI 응답 저장
    assistant_msg = ChatMessage(role="assistant", content=ai_response["content"])
    db.add(assistant_msg)
    await db.commit()

    # 일정 추가 액션 처리
    if ai_response.get("action") == "add_schedule":
        from app.models.models import Schedule
        data = ai_response["action_data"]
        schedule = Schedule(
            title=data.get("title", ""),
            date=data.get("date", ""),
            category=data.get("category", "general"),
        )
        db.add(schedule)
        await db.commit()

    return ChatResponse(**ai_response)


@router.get("/history")
async def get_history(limit: int = 50, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(ChatMessage).order_by(ChatMessage.timestamp.desc()).limit(limit)
    )
    messages = result.scalars().all()
    return [{"id": m.id, "role": m.role, "content": m.content, "timestamp": str(m.timestamp)} for m in reversed(messages)]
