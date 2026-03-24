const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface Schedule {
  id: number;
  title: string;
  date: string;
  category: string;
  description: string;
  d_day: number | null;
  created_at: string | null;
}

export interface ChatSourceInfo {
  title: string;
  source_type: string;
}

export interface ChatMessage {
  id?: number;
  role: string;
  content: string;
  action?: string | null;
  action_data?: Record<string, string> | null;
  sources?: ChatSourceInfo[] | null;
  timestamp?: string;
}

export interface TaskItem {
  id: number;
  task_type: string;
  description: string;
  status: string;
  progress: number;
  result: string;
}

export interface Recording {
  id: number;
  original_name: string;
  transcript: string;
  summary: string;
  key_points: string;
  exam_points: string;
  status: string;
  created_at: string | null;
}

export interface Note {
  id: number;
  title: string;
  content: string;
  pdf_path: string;
  source_type: string;
  created_at: string | null;
}

export interface SelectedSource {
  id: number;
  title: string;
  source_type: string;
}

// Chat
export async function sendChatMessage(message: string, selectedSources?: SelectedSource[]): Promise<ChatMessage> {
  const res = await fetch(`${API_BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ 
      message,
      selected_sources: selectedSources || null
    }),
  });
  return res.json();
}

export async function getChatHistory(): Promise<ChatMessage[]> {
  const res = await fetch(`${API_BASE}/api/chat/history`);
  return res.json();
}

// Schedules
export async function getSchedules(): Promise<Schedule[]> {
  const res = await fetch(`${API_BASE}/api/schedules`);
  return res.json();
}

export async function createSchedule(data: {
  title: string;
  date: string;
  category?: string;
  description?: string;
}): Promise<Schedule> {
  const res = await fetch(`${API_BASE}/api/schedules`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.json();
}

export async function deleteSchedule(id: number): Promise<void> {
  await fetch(`${API_BASE}/api/schedules/${id}`, { method: "DELETE" });
}

// Recordings
export async function uploadRecording(file: File, materialFile?: File | null): Promise<Recording> {
  const formData = new FormData();
  formData.append("file", file);
  if (materialFile) {
    formData.append("material_file", materialFile);
  }
  const res = await fetch(`${API_BASE}/api/recordings/upload`, {
    method: "POST",
    body: formData,
  });
  return res.json();
}

export async function getRecordings(): Promise<Recording[]> {
  const res = await fetch(`${API_BASE}/api/recordings`);
  return res.json();
}

export async function deleteRecording(id: number): Promise<void> {
  await fetch(`${API_BASE}/api/recordings/${id}`, { method: "DELETE" });
}

export async function updateRecording(id: number, originalName: string): Promise<Recording> {
  const res = await fetch(`${API_BASE}/api/recordings/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ original_name: originalName }),
  });
  return res.json();
}

// Notes
export async function getNotes(): Promise<Note[]> {
  const res = await fetch(`${API_BASE}/api/notes`);
  return res.json();
}

export async function generateNote(recordingId: number): Promise<Note> {
  const res = await fetch(`${API_BASE}/api/notes/generate/${recordingId}`, {
    method: "POST",
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || "노트 생성 실패");
  }
  return res.json();
}

export async function deleteNote(id: number): Promise<void> {
  await fetch(`${API_BASE}/api/notes/${id}`, { method: "DELETE" });
}

export async function updateNote(id: number, title: string): Promise<Note> {
  const res = await fetch(`${API_BASE}/api/notes/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
  return res.json();
}

export async function exportNoteToNotion(noteId: number, apiKey: string, databaseId: string): Promise<{message: string, url: string}> {
  const res = await fetch(`${API_BASE}/api/notes/${noteId}/export/notion`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_key: apiKey, database_id: databaseId })
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || "Notion 내보내기 실패");
  }
  return res.json();
}

// Tasks
export async function getTasks(): Promise<TaskItem[]> {
  const res = await fetch(`${API_BASE}/api/tasks`);
  return res.json();
}

// WebSocket
export function connectTaskWebSocket(onMessage: (tasks: TaskItem[]) => void): WebSocket {
  const wsUrl = API_BASE.replace("http", "ws");
  const ws = new WebSocket(`${wsUrl}/ws/tasks`);
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.type === "task_update") {
      onMessage(data.tasks);
    }
  };
  return ws;
}
