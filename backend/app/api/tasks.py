from fastapi import APIRouter
from app.services.task_queue import get_all_tasks
from app.schemas.schemas import TaskResponse
from typing import List

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


@router.get("", response_model=List[TaskResponse])
async def get_tasks():
    tasks = get_all_tasks()
    return [
        TaskResponse(
            id=t["id"],
            task_type=t["task_type"],
            description=t["description"],
            status=t["status"],
            progress=t["progress"],
            result=t.get("result", ""),
            created_at=None,
        )
        for t in tasks
    ]
