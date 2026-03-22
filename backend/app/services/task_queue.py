import asyncio
from typing import Dict, List
from datetime import datetime

# In-memory task queue (simple implementation)
_task_queue: Dict[int, dict] = {}
_task_counter = 0
_subscribers: List = []


def create_task(task_type: str, description: str) -> int:
    global _task_counter
    _task_counter += 1
    task_id = _task_counter
    _task_queue[task_id] = {
        "id": task_id,
        "task_type": task_type,
        "description": description,
        "status": "pending",
        "progress": 0,
        "result": "",
        "created_at": datetime.now().isoformat(),
    }
    _notify_subscribers()
    return task_id


def update_task(task_id: int, status: str = None, progress: int = None, result: str = None):
    if task_id in _task_queue:
        if status:
            _task_queue[task_id]["status"] = status
        if progress is not None:
            _task_queue[task_id]["progress"] = progress
        if result:
            _task_queue[task_id]["result"] = result
        _notify_subscribers()


def get_all_tasks() -> list:
    return list(_task_queue.values())


def get_task(task_id: int) -> dict:
    return _task_queue.get(task_id)


def add_subscriber(ws):
    _subscribers.append(ws)


def remove_subscriber(ws):
    if ws in _subscribers:
        _subscribers.remove(ws)


def _notify_subscribers():
    import json
    data = json.dumps({"type": "task_update", "tasks": get_all_tasks()})
    for ws in _subscribers[:]:
        try:
            asyncio.create_task(ws.send_text(data))
        except Exception:
            _subscribers.remove(ws)
