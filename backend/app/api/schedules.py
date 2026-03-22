from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import datetime, date
from app.core.database import get_db
from app.models.models import Schedule
from app.schemas.schemas import ScheduleCreate, ScheduleResponse
from typing import List

router = APIRouter(prefix="/api/schedules", tags=["schedules"])


def calc_d_day(date_str: str) -> int:
    try:
        target = datetime.strptime(date_str, "%Y-%m-%d").date()
        today = date.today()
        return (target - today).days
    except ValueError:
        return 0


@router.get("", response_model=List[ScheduleResponse])
async def get_schedules(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Schedule).order_by(Schedule.date.asc()))
    schedules = result.scalars().all()
    responses = []
    for s in schedules:
        resp = ScheduleResponse(
            id=s.id,
            title=s.title,
            date=s.date,
            category=s.category,
            description=s.description or "",
            d_day=calc_d_day(s.date),
            created_at=s.created_at,
        )
        responses.append(resp)
    return responses


@router.post("", response_model=ScheduleResponse)
async def create_schedule(schedule: ScheduleCreate, db: AsyncSession = Depends(get_db)):
    db_schedule = Schedule(**schedule.model_dump())
    db.add(db_schedule)
    await db.commit()
    await db.refresh(db_schedule)
    return ScheduleResponse(
        id=db_schedule.id,
        title=db_schedule.title,
        date=db_schedule.date,
        category=db_schedule.category,
        description=db_schedule.description or "",
        d_day=calc_d_day(db_schedule.date),
        created_at=db_schedule.created_at,
    )


@router.delete("/{schedule_id}")
async def delete_schedule(schedule_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Schedule).where(Schedule.id == schedule_id))
    schedule = result.scalar_one_or_none()
    if not schedule:
        raise HTTPException(status_code=404, detail="일정을 찾을 수 없습니다")
    await db.delete(schedule)
    await db.commit()
    return {"message": "일정이 삭제되었습니다"}
