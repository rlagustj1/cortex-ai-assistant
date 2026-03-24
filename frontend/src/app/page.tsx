"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Sidebar from "@/components/dashboard/Sidebar";
import CalendarWidget from "@/components/calendar/CalendarWidget";
import DDayWidget from "@/components/calendar/DDayWidget";
import ChatPanel from "@/components/chat/ChatPanel";
import TaskQueueWidget from "@/components/tasks/TaskQueueWidget";
import {
  sendChatMessage,
  getChatHistory,
  getSchedules,
  createSchedule,
  deleteSchedule,
  getTasks,
  uploadRecording,
  getRecordings,
  deleteRecording,
  getNotes,
  generateNote,
  deleteNote,
  exportNoteToNotion,
  updateNote,
  updateRecording,
  connectTaskWebSocket,
} from "@/lib/api";
import type { ChatMessage, Schedule, TaskItem, Recording, Note } from "@/lib/api";
import {
  Upload,
  FileText,
  Mic,
  Plus,
  ChevronRight,
  TrendingUp,
  Brain,
  Calendar,
  BookOpen,
  Trash2,
  Pencil,
  Check,
  X,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import MermaidGraph from "@/components/MermaidGraph";
import React from "react";

// --- Optimized Components for Recording Detail ---

const SummaryView = React.memo(({ summary }: { summary: string }) => {
  return (
    <div>
      <h3 style={{ fontSize: "16px", fontWeight: 600, color: "var(--accent-primary)", display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
        <Brain size={18} /> 기계학습 기반 상세 요약 및 구조도
      </h3>
      <div className="markdown-body" style={{ fontSize: "15px", lineHeight: 1.8, color: "var(--text-primary)", background: "var(--bg-input)", padding: "20px", borderRadius: "12px", minHeight: "200px" }}>
        <ReactMarkdown
          components={{
            h3: ({node, ...props}) => <h3 style={{marginTop: "24px", marginBottom: "12px", fontSize: "18px", fontWeight: 700}} {...props} />,
            p: ({node, ...props}) => <p style={{marginBottom: "16px"}} {...props} />,
            ul: ({node, ...props}) => <ul style={{marginLeft: "24px", marginBottom: "16px", listStyle: "disc"}} {...props} />,
            li: ({node, ...props}) => <li style={{marginBottom: "6px"}} {...props} />,
            code(props) {
              const {children, className, ...rest} = props;
              const match = /language-(\w+)/.exec(className || '');
              const isMermaid = match && match[1] === 'mermaid';
              if (isMermaid) {
                return <MermaidGraph chart={String(children).replace(/\n$/, '')} />;
              }
              return <code className={className} style={{background: "rgba(0,0,0,0.3)", padding: "2px 6px", borderRadius: "4px"}} {...rest}>{children}</code>;
            }
          }}
        >
          {summary}
        </ReactMarkdown>
      </div>
    </div>
  );
});

const TranscriptHighlighter = ({ 
  transcriptArray, 
  currentTime, 
  onSeek 
}: { 
  transcriptArray: any[], 
  currentTime: number, 
  onSeek: (time: number) => void 
}) => {
  const isSegmented = transcriptArray.length > 0 && transcriptArray[0]?.start !== -1;
  
  if (!isSegmented) {
    return (
      <div>
        <h3 style={{ fontSize: "16px", fontWeight: 600, color: "var(--info)", display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
          <FileText size={18} /> 수업 내용 전체 (전체 텍스트)
        </h3>
        <div style={{ fontSize: "15px", lineHeight: 1.8, color: "var(--text-secondary)", background: "var(--bg-input)", padding: "20px", borderRadius: "12px" }}>
          {transcriptArray[0]?.text || "텍스트 내용이 없습니다."}
        </div>
      </div>
    );
  }

  // 그룹화: 큰 공백이 있거나 일정 개수 이상이면 문단 나누기
  const paragraphs: any[][] = [];
  let currentParagraph: any[] = [];
  
  transcriptArray.forEach((seg, i) => {
    const prevSeg = transcriptArray[i - 1];
    const isBigPause = prevSeg && (seg.start - prevSeg.end > 2.0);
    
    if (isBigPause || currentParagraph.length >= 8) {
      paragraphs.push(currentParagraph);
      currentParagraph = [seg];
    } else {
      currentParagraph.push(seg);
    }
  });
  if (currentParagraph.length > 0) paragraphs.push(currentParagraph);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div>
      <h3 style={{ fontSize: "16px", fontWeight: 600, color: "var(--info)", display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
        <FileText size={18} /> 수업 내용 전체 (스크립트 하이라이팅)
      </h3>
      <div 
        style={{ 
          background: "var(--bg-input)", 
          padding: "20px", 
          borderRadius: "12px", 
          maxHeight: "600px", 
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: "24px"
        }}
      >
        {paragraphs.map((p, pi) => (
          <div key={pi} style={{ display: "flex", gap: "16px" }}>
            <div style={{ 
              fontSize: "12px", 
              fontWeight: 700, 
              color: "var(--accent-primary)", 
              width: "40px", 
              opacity: 0.7, 
              paddingTop: "4px",
              fontFamily: "monospace" 
            }}>
              {formatTime(p[0].start)}
            </div>
            <div style={{ flex: 1, display: "flex", flexWrap: "wrap", gap: "0 6px", lineHeight: 2 }}>
              {p.map((seg, i) => {
                const isActive = currentTime >= seg.start && currentTime <= (seg.end + 0.5); // 약간의 여유를 줌
                return (
                  <span 
                    key={i}
                    onClick={() => onSeek(seg.start)}
                    style={{
                      cursor: "pointer",
                      background: isActive ? "rgba(124, 92, 252, 0.45)" : "transparent",
                      color: isActive ? "white" : "var(--text-secondary)",
                      borderRadius: "4px",
                      padding: "2px 6px",
                      transition: "background 0.1s ease",
                      fontWeight: isActive ? 600 : 400,
                      boxShadow: isActive ? "0 0 10px rgba(124, 92, 252, 0.3)" : "none"
                    }}
                  >
                    {seg.text}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

SummaryView.displayName = "SummaryView";

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [generatingNoteId, setGeneratingNoteId] = useState<number | null>(null);
  const [selectedRecording, setSelectedRecording] = useState<Recording | null>(null);
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isNotionExporting, setIsNotionExporting] = useState(false);
  const [currentPlaybackTime, setCurrentPlaybackTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  
  // Renaming state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingType, setEditingType] = useState<"recording" | "note" | null>(null);
  const [editTitle, setEditTitle] = useState("");

  const audioRef = useRef<HTMLAudioElement>(null);
  const noteRef = useRef<HTMLDivElement>(null);

  // Add schedule form
  const [showAddSchedule, setShowAddSchedule] = useState(false);
  const [newSchedule, setNewSchedule] = useState({ title: "", date: "", category: "general" });

  // Upload recording form
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadAudioFile, setUploadAudioFile] = useState<File | null>(null);
  const [uploadMaterialFile, setUploadMaterialFile] = useState<File | null>(null);

  // Initial data load (with error handling for when backend is offline)
  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [schedulesData, tasksData, historyData, recordingsData, notesData] = await Promise.allSettled([
        getSchedules(),
        getTasks(),
        getChatHistory(),
        getRecordings(),
        getNotes(),
      ]);
      if (schedulesData.status === "fulfilled") setSchedules(schedulesData.value);
      if (tasksData.status === "fulfilled") setTasks(tasksData.value);
      if (historyData.status === "fulfilled") setChatMessages(historyData.value);
      if (recordingsData.status === "fulfilled") setRecordings(recordingsData.value);
      if (notesData.status === "fulfilled") setNotes(notesData.value);
    } catch (e) {
      console.log("Backend not available, running in demo mode");
    }
  };

  const handleGenerateNote = async (recordingId: number) => {
    setGeneratingNoteId(recordingId);
    try {
      await generateNote(recordingId);
      await loadData();
      alert("노트가 성공적으로 생성되었습니다. '학습 노트' 탭에서 확인하세요!");
    } catch (error: any) {
      alert(`노트 생성 실패: ${error.message}`);
    } finally {
      setGeneratingNoteId(null);
    }
  };

  const handleExportPDF = async () => {
    if (!noteRef.current || !selectedNote) return;
    
    setIsExporting(true);
    // Add a class to force light theme rendering for PDF
    noteRef.current.classList.add('pdf-export-active');
    
    try {
      // html2pdf is imported dynamically to avoid SSR issues
      const html2pdf = (await import("html2pdf.js")).default;
      
      const opt = {
        margin:       10,
        filename:     `${selectedNote.title}.pdf`,
        image:        { type: 'jpeg' as const, quality: 0.98 },
        html2canvas:  { scale: 2, useCORS: true, logging: false },
        jsPDF:        { unit: 'mm' as const, format: 'a4' as const, orientation: 'portrait' as const }
      };
      
      await html2pdf().set(opt).from(noteRef.current).save();
    } catch (e) {
      console.error("PDF Export failed:", e);
      alert("PDF 내보내기 중 오류가 발생했습니다.");
    } finally {
      setIsExporting(false);
      noteRef.current.classList.remove('pdf-export-active');
    }
  };

  const handleExportNotion = async () => {
    if (!selectedNote) return;
    
    setIsNotionExporting(true);
    try {
      // API 키와 DB ID를 서버에 맡기기 위해 빈 값을 전송합니다. 백엔드에서 .env를 사용하게 됩니다.
      const result = await exportNoteToNotion(selectedNote.id, "", "");
      alert(`성공적으로 내보냈습니다!\nURL: ${result.url}`);
    } catch (e: any) {
      alert(`Notion 내보내기 실패: ${e.message}`);
    } finally {
      setIsNotionExporting(false);
    }
  };

  // WebSocket for task updates
  useEffect(() => {
    try {
      const ws = connectTaskWebSocket((updatedTasks) => {
        setTasks(updatedTasks);
      });
      return () => ws.close();
    } catch (e) {
      console.log("WebSocket not available");
    }
  }, []);

  // Chat
  const handleSendMessage = useCallback(async (message: string, selectedSources?: any[]) => {
    setChatMessages((prev) => [...prev, { role: "user", content: message }]);
    setChatLoading(true);
    try {
      const response = await sendChatMessage(message, selectedSources);
      setChatMessages((prev) => [...prev, response]);
      // Refresh schedules if schedule action
      if (response.action === "add_schedule") {
        const updated = await getSchedules();
        setSchedules(updated);
      }
    } catch (e) {
      setChatMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "⚠️ 백엔드 서버에 연결할 수 없습니다. 서버가 실행 중인지 확인해주세요.\n\n`cd backend && python -m uvicorn main:app --reload`",
        },
      ]);
    }
    setChatLoading(false);
  }, []);

  // Schedule
  const handleAddSchedule = async () => {
    if (!newSchedule.title || !newSchedule.date) return;
    try {
      await createSchedule(newSchedule);
      const updated = await getSchedules();
      setSchedules(updated);
      setNewSchedule({ title: "", date: "", category: "general" });
      setShowAddSchedule(false);
    } catch (e) {
      console.error("Failed to add schedule");
    }
  };

  const handleDeleteSchedule = async (id: number) => {
    try {
      await deleteSchedule(id);
      setSchedules((prev) => prev.filter((s) => s.id !== id));
    } catch (e) {
      console.error("Failed to delete schedule");
    }
  };

  // Recording upload
  const handleUploadSubmit = async () => {
    if (!uploadAudioFile) {
        alert("녹음 파일을 선택해주세요.");
        return;
    }

    setUploading(true);
    try {
      await uploadRecording(uploadAudioFile, uploadMaterialFile);
      await loadData();
      setShowUploadModal(false);
      setUploadAudioFile(null);
      setUploadMaterialFile(null);
    } catch (error) {
      console.error("녹음 업로드 실패:", error);
      alert("녹음 업로드 중 오류가 발생했습니다.");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteRecording = async (id: number) => {
    if (!confirm("정말 이 녹음을 삭제하시겠습니까?")) return;
    
    try {
      await deleteRecording(id);
      await loadData();
    } catch (error) {
      console.error("녹음 삭제 실패:", error);
    }
  };

  const handleRenameRecording = async (id: number, newName: string) => {
    try {
      await updateRecording(id, newName);
      setRecordings(prev => prev.map(r => r.id === id ? { ...r, original_name: newName } : r));
      if (selectedRecording?.id === id) {
        setSelectedRecording({ ...selectedRecording, original_name: newName });
      }
      setEditingId(null);
    } catch (error) {
      console.error("녹음 이름 변경 실패:", error);
    }
  };

  const handleRenameNote = async (id: number, newTitle: string) => {
    try {
      await updateNote(id, newTitle);
      setNotes(prev => prev.map(n => n.id === id ? { ...n, title: newTitle } : n));
      if (selectedNote?.id === id) {
        setSelectedNote({ ...selectedNote, title: newTitle });
      }
      setEditingId(null);
    } catch (error) {
      console.error("노트 이름 변경 실패:", error);
    }
  };

  // Stats
  const totalSchedules = schedules.length;
  const upcomingSchedules = schedules.filter((s) => (s.d_day ?? -1) >= 0).length;
  const completedTasks = tasks.filter((t) => t.status === "completed").length;
  const totalRecordings = recordings.length;

  const stats = [
    { label: "전체 일정", value: totalSchedules, icon: Calendar, color: "#7c5cfc" },
    { label: "다가오는 일정", value: upcomingSchedules, icon: TrendingUp, color: "#fbbf24" },
    { label: "완료된 작업", value: completedTasks, icon: Brain, color: "#4ade80" },
    { label: "수업 녹음", value: totalRecordings, icon: BookOpen, color: "#60a5fa" },
  ];

  // ---- Render by tab ----
  const renderContent = () => {
    switch (activeTab) {
      case "chat":
        return (
          <div className="fade-in" style={{ height: "calc(100vh - 80px)" }}>
            <ChatPanel
              messages={chatMessages}
              onSendMessage={handleSendMessage}
              isLoading={chatLoading}
              recordings={recordings}
              notes={notes}
              fullScreen
            />
          </div>
        );

      case "calendar":
        return (
          <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: "20px", fontWeight: 700 }}>📅 일정 관리</h2>
              <button className="glow-btn" onClick={() => setShowAddSchedule(!showAddSchedule)}>
                <Plus size={16} /> 일정 추가
              </button>
            </div>

            {showAddSchedule && (
              <div className="glass-card fade-in" style={{ padding: "20px" }}>
                <div style={{ display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap" }}>
                  <div style={{ flex: 1, minWidth: "200px" }}>
                    <label style={{ fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px", display: "block" }}>일정 제목</label>
                    <input
                      type="text"
                      value={newSchedule.title}
                      onChange={(e) => setNewSchedule({ ...newSchedule, title: e.target.value })}
                      placeholder="예: 물리 수행평가"
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        borderRadius: "10px",
                        border: "1px solid var(--border-color)",
                        background: "var(--bg-input)",
                        color: "var(--text-primary)",
                        fontSize: "13px",
                        outline: "none",
                      }}
                    />
                  </div>
                  <div style={{ minWidth: "160px" }}>
                    <label style={{ fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px", display: "block" }}>날짜</label>
                    <input
                      type="date"
                      value={newSchedule.date}
                      onChange={(e) => setNewSchedule({ ...newSchedule, date: e.target.value })}
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        borderRadius: "10px",
                        border: "1px solid var(--border-color)",
                        background: "var(--bg-input)",
                        color: "var(--text-primary)",
                        fontSize: "13px",
                        outline: "none",
                      }}
                    />
                  </div>
                  <div style={{ minWidth: "130px" }}>
                    <label style={{ fontSize: "12px", color: "var(--text-secondary)", marginBottom: "6px", display: "block" }}>카테고리</label>
                    <select
                      value={newSchedule.category}
                      onChange={(e) => setNewSchedule({ ...newSchedule, category: e.target.value })}
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        borderRadius: "10px",
                        border: "1px solid var(--border-color)",
                        background: "var(--bg-input)",
                        color: "var(--text-primary)",
                        fontSize: "13px",
                        outline: "none",
                      }}
                    >
                      <option value="general">일반</option>
                      <option value="exam">시험</option>
                      <option value="assignment">과제</option>
                      <option value="presentation">발표</option>
                      <option value="study">공부</option>
                    </select>
                  </div>
                  <button className="glow-btn" onClick={handleAddSchedule} style={{ padding: "10px 24px" }}>
                    추가
                  </button>
                </div>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
              <CalendarWidget schedules={schedules} />
              <DDayWidget schedules={schedules} onDelete={handleDeleteSchedule} />
            </div>
          </div>
        );

      case "recordings":
        if (selectedRecording) {
          // Parse transcript if it's JSON
          let transcriptArray: {start: number, end: number, text: string}[] = [];
          try {
            if (selectedRecording.transcript.trim().startsWith("[")) {
              transcriptArray = JSON.parse(selectedRecording.transcript);
            } else {
              // Legacy fallback: Use -1 for start/end to disable highlighting
              transcriptArray = [{start: -1, end: -1, text: selectedRecording.transcript}];
            }
          } catch (e) {
            transcriptArray = [{start: -1, end: -1, text: selectedRecording.transcript}];
          }

          return (
            <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "20px", paddingBottom: "100px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <button
                    onClick={() => {
                      setSelectedRecording(null);
                      setCurrentPlaybackTime(0);
                    }}
                    style={{ background: "none", border: "none", color: "var(--accent-primary)", cursor: "pointer", display: "flex", alignItems: "center", fontWeight: 600, fontSize: "14px" }}
                  >
                    <ChevronRight size={18} style={{ transform: "rotate(180deg)", marginRight: "4px" }} /> 목록으로 돌아가기
                  </button>
                </div>
                <button
                  className="glow-btn"
                  onClick={() => handleGenerateNote(selectedRecording.id)}
                  disabled={generatingNoteId === selectedRecording.id}
                  style={{
                    padding: "8px 16px",
                    fontSize: "13px",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    opacity: generatingNoteId === selectedRecording.id ? 0.7 : 1,
                    cursor: generatingNoteId === selectedRecording.id ? "wait" : "pointer"
                  }}
                >
                  <FileText size={16} />
                  {generatingNoteId === selectedRecording.id ? "노트 생성 중..." : "이 수업으로 학습 노트 생성"}
                </button>
              </div>
              
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
                <h2 style={{ fontSize: "24px", fontWeight: 700 }}>{selectedRecording.original_name}</h2>
                <div className="glass-card" style={{ padding: "10px 16px", display: "flex", alignItems: "center", gap: "12px" }}>
                  <audio 
                    ref={audioRef}
                    src={`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/api/recordings/audio/${selectedRecording.id}`}
                    controls
                    onTimeUpdate={(e) => setCurrentPlaybackTime(e.currentTarget.currentTime)}
                    style={{ height: "32px" }}
                  />
                  <div style={{ display: "flex", gap: "4px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                    {[1, 1.25, 1.5, 2, 2.5, 3, 4].map(speed => (
                      <button 
                        key={speed}
                        onClick={() => {
                          setPlaybackRate(speed);
                          if (audioRef.current) audioRef.current.playbackRate = speed;
                        }}
                        style={{
                          padding: "4px 6px",
                          borderRadius: "6px",
                          fontSize: "10px",
                          fontWeight: 600,
                          background: playbackRate === speed ? "var(--accent-primary)" : "var(--bg-input)",
                          color: "white",
                          border: "none",
                          cursor: "pointer",
                          minWidth: "32px"
                        }}
                      >
                        {speed}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              
              <div className="glass-card" style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "24px" }}>
                <SummaryView summary={selectedRecording.summary || "요약 내용이 없습니다."} />
                <TranscriptHighlighter 
                  transcriptArray={transcriptArray} 
                  currentTime={currentPlaybackTime}
                  onSeek={(time) => {
                    if (audioRef.current) {
                      audioRef.current.currentTime = time;
                      audioRef.current.play();
                    }
                  }}
                />
              </div>
            </div>
          );
        }

        return (
          <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: "20px", fontWeight: 700 }}>🎙️ 수업 녹음 분석</h2>
              <button 
                className="glow-btn" 
                onClick={() => setShowUploadModal(!showUploadModal)}
                style={{ display: "flex", alignItems: "center", gap: "6px" }}
              >
                <Upload size={16} />
                새 녹음 업로드
              </button>
            </div>

            {showUploadModal && (
              <div className="glass-card fade-in" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px", background: "rgba(20,20,30,0.8)", border: "1px solid var(--accent-primary)" }}>
                <h3 style={{ fontSize: "16px", fontWeight: 600, color: "var(--accent-primary)", marginBottom: "4px" }}>새 녹음 분석 요청</h3>
                
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <label style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: 500 }}>
                    1. 수업 녹음 파일 (필수)
                  </label>
                  <input
                    type="file"
                    accept="audio/*,video/*"
                    onChange={(e) => setUploadAudioFile(e.target.files?.[0] || null)}
                    className="glass-input"
                    style={{ padding: "8px" }}
                  />
                  {uploadAudioFile && <span style={{ fontSize: "12px", color: "var(--info)" }}>선택됨: {uploadAudioFile.name} ({(uploadAudioFile.size / 1024 / 1024).toFixed(2)} MB)</span>}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <label style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: 500 }}>
                    2. 수업 필기/교재 첨부 (선택) - PDF, PPTX, 이미지
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.pptx,.ppt,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setUploadMaterialFile(e.target.files?.[0] || null)}
                    className="glass-input"
                    style={{ padding: "8px" }}
                  />
                  {uploadMaterialFile && <span style={{ fontSize: "12px", color: "var(--info)" }}>선택됨: {uploadMaterialFile.name} ({(uploadMaterialFile.size / 1024 / 1024).toFixed(2)} MB)</span>}
                  <p style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px", lineHeight: 1.4 }}>
                    해당 수업의 교안이나 칠판 필기 사진을 첨부하면, AI가 녹음에 빠진 텍스트(판서 등)까지 분석하여 더 완벽하게 노트를 요약합니다!
                  </p>
                </div>

                <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end", marginTop: "8px" }}>
                  <button
                    onClick={() => {
                        setShowUploadModal(false);
                        setUploadAudioFile(null);
                        setUploadMaterialFile(null);
                    }}
                    style={{
                      padding: "8px 16px",
                      borderRadius: "8px",
                      border: "1px solid var(--border)",
                      background: "transparent",
                      color: "var(--text-secondary)",
                      cursor: "pointer",
                      fontSize: "13px"
                    }}
                  >
                    취소
                  </button>
                  <button
                    onClick={handleUploadSubmit}
                    disabled={!uploadAudioFile || uploading}
                    className="glow-btn"
                    style={{
                      padding: "8px 16px",
                      borderRadius: "8px",
                      border: "none",
                      color: "white",
                      cursor: !uploadAudioFile || uploading ? "not-allowed" : "pointer",
                      fontSize: "13px",
                      opacity: !uploadAudioFile || uploading ? 0.5 : 1
                    }}
                  >
                    {uploading ? "업로드 및 분석 중..." : "업로드 & 분석 시작"}
                  </button>
                </div>
              </div>
            )}

            {recordings.length === 0 ? (
              <div
                className="glass-card"
                style={{
                  padding: "60px 20px",
                  textAlign: "center",
                  color: "var(--text-muted)",
                }}
              >
                <Mic size={40} style={{ margin: "0 auto 12px", opacity: 0.4 }} />
                <p style={{ fontSize: "14px" }}>아직 업로드된 녹음이 없습니다</p>
                <p style={{ fontSize: "12px", marginTop: "4px" }}>수업 녹음을 업로드하면 AI가 자동으로 분석합니다</p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {recordings.map((rec) => (
                  <div 
                    key={rec.id} 
                    className="glass-card" 
                    style={{ 
                      padding: "16px 20px", 
                      cursor: rec.status === "completed" ? "pointer" : "default",
                      transition: "transform 0.2s, box-shadow 0.2s"
                    }}
                    onClick={() => {
                      if (rec.status === "completed") {
                        setSelectedRecording(rec);
                      }
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", flex: 1 }}>
                        <Mic size={18} color="var(--accent-primary)" />
                        {editingId === rec.id && editingType === "recording" ? (
                          <div style={{ display: "flex", gap: "6px", flex: 1 }} onClick={(e) => e.stopPropagation()}>
                            <input
                              autoFocus
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") handleRenameRecording(rec.id, editTitle);
                                if (e.key === "Escape") setEditingId(null);
                              }}
                              className="glass-input"
                              style={{ padding: "4px 8px", fontSize: "13px", height: "30px", flex: 1 }}
                            />
                            <button onClick={() => handleRenameRecording(rec.id, editTitle)} className="icon-btn success">
                              <Check size={14} />
                            </button>
                            <button onClick={() => setEditingId(null)} className="icon-btn">
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <span style={{ fontWeight: 600, fontSize: "14px" }}>{rec.original_name}</span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingId(rec.id);
                                setEditingType("recording");
                                setEditTitle(rec.original_name);
                              }}
                              style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: "4px" }}
                            >
                              <Pencil size={12} />
                            </button>
                          </div>
                        )}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <div 
                          className={`badge ${rec.status === "completed" ? "badge-success" : rec.status === "processing" ? "badge-running" : rec.status === "failed" ? "badge-error" : "badge-warning"}`}
                          style={{ marginRight: "10px" }}
                        >
                          {rec.status === "completed" ? "분석 완료" : rec.status === "processing" ? "분석 중" : rec.status === "failed" ? "분석 실패" : "대기 중"}
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteRecording(rec.id);
                          }}
                          style={{
                            background: "none",
                            border: "none",
                            color: "var(--text-muted)",
                            cursor: "pointer",
                            padding: "4px",
                            display: "flex",
                            alignItems: "center",
                            borderRadius: "4px",
                            transition: "background 0.2s"
                          }}
                          onMouseOver={(e) => (e.currentTarget.style.background = "rgba(255, 100, 100, 0.1)")}
                          onMouseOut={(e) => (e.currentTarget.style.background = "none")}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                    {rec.status === "completed" && rec.summary && (
                      <div style={{ fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.6, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                        <p style={{ fontWeight: 600, color: "var(--text-primary)", marginBottom: "4px" }}>📋 요약 미리보기</p>
                        <p>{rec.summary}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case "notes":
        if (selectedNote) {
          return (
            <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "20px", paddingBottom: "100px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                <button
                  onClick={() => setSelectedNote(null)}
                  style={{ background: "none", border: "none", color: "var(--accent-primary)", cursor: "pointer", display: "flex", alignItems: "center", fontWeight: 600, fontSize: "14px" }}
                >
                  <ChevronRight size={18} style={{ transform: "rotate(180deg)", marginRight: "4px" }} /> 노트 목록으로
                </button>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    className="glow-btn"
                    onClick={handleExportNotion}
                    disabled={isNotionExporting}
                    style={{ 
                      padding: "8px 16px", 
                      fontSize: "13px", 
                      display: "flex", 
                      alignItems: "center", 
                      gap: "6px",
                      opacity: isNotionExporting ? 0.7 : 1,
                      cursor: isNotionExporting ? "wait" : "pointer",
                      background: "rgba(255, 255, 255, 0.1)",
                      border: "1px solid rgba(255, 255, 255, 0.2)"
                    }}
                  >
                    <BookOpen size={16} />
                    {isNotionExporting ? "노션 내보내는 중..." : "Notion으로 내보내기"}
                  </button>
                  <button
                    className="glow-btn"
                    onClick={handleExportPDF}
                    disabled={isExporting}
                    style={{ 
                      padding: "8px 16px", 
                      fontSize: "13px", 
                      display: "flex", 
                      alignItems: "center", 
                      gap: "6px",
                      opacity: isExporting ? 0.7 : 1,
                      cursor: isExporting ? "wait" : "pointer"
                    }}
                  >
                    <TrendingUp size={16} />
                    {isExporting ? "PDF 변환 중..." : "PDF로 내보내기"}
                  </button>
                </div>
              </div>
              
              <div 
                ref={noteRef}
                className="glass-card" 
                style={{ padding: "32px", background: "var(--bg-panel)", color: "var(--text-primary)" }}
              >
                <div className="markdown-body" style={{ fontSize: "15px", lineHeight: 1.8 }}>
                  <ReactMarkdown
                    components={{
                      h1: ({node, ...props}) => <h1 style={{fontSize: "28px", fontWeight: 800, marginBottom: "24px", color: "var(--accent-primary)", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px"}} {...props} />,
                      h2: ({node, ...props}) => <h2 style={{fontSize: "20px", fontWeight: 700, marginTop: "32px", marginBottom: "16px"}} {...props} />,
                      h3: ({node, ...props}) => <h3 style={{fontSize: "17px", fontWeight: 600, marginTop: "24px", marginBottom: "12px", color: "var(--text-secondary)"}} {...props} />,
                      p: ({node, ...props}) => <p style={{marginBottom: "16px"}} {...props} />,
                      ul: ({node, ...props}) => <ul style={{marginLeft: "24px", marginBottom: "16px", listStyleType: "disc"}} {...props} />,
                      li: ({node, ...props}) => <li style={{marginBottom: "8px"}} {...props} />,
                      strong: ({node, ...props}) => <strong style={{fontWeight: 700, color: "var(--info)"}} {...props} />,
                      blockquote: ({node, ...props}) => <blockquote style={{borderLeft: "4px solid var(--accent-primary)", paddingLeft: "16px", margin: "16px 0", fontStyle: "italic", background: "var(--bg-input)", padding: "12px 16px", borderRadius: "0 8px 8px 0"}} {...props} />,
                      hr: ({node, ...props}) => <hr style={{margin: "32px 0", borderTop: "1px solid var(--border-color)", borderLeft: "none"}} {...props} />
                    }}
                  >
                    {selectedNote.content}
                  </ReactMarkdown>
                </div>
              </div>
            </div>
          );
        }

        return (
          <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <h2 style={{ fontSize: "20px", fontWeight: 700 }}>📝 학습 노트</h2>
            
            {notes.length === 0 ? (
              <div
                className="glass-card"
                style={{
                  padding: "60px 20px",
                  textAlign: "center",
                  color: "var(--text-muted)",
                }}
              >
                <FileText size={40} style={{ margin: "0 auto 12px", opacity: 0.4 }} />
                <p style={{ fontSize: "14px" }}>생성된 노트가 언제나 이곳에 보관됩니다</p>
                <p style={{ fontSize: "12px", marginTop: "4px" }}>'수업 녹음' 탭에서 분석이 완료된 녹음을 기반으로 노트를 캡쳐해보세요!</p>
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "20px" }}>
                {notes.map((note) => (
                  <div 
                    key={note.id} 
                    className="glass-card" 
                    style={{ 
                      padding: "20px", 
                      cursor: "pointer",
                      transition: "transform 0.2s, box-shadow 0.2s",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      minHeight: "150px"
                    }}
                    onClick={() => setSelectedNote(note)}
                    onMouseOver={(e) => (e.currentTarget.style.transform = "translateY(-4px)")}
                    onMouseOut={(e) => (e.currentTarget.style.transform = "none")}
                  >
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px", width: "100%" }}>
                        {editingId === note.id && editingType === "note" ? (
                          <div style={{ display: "flex", gap: "6px", width: "100%" }} onClick={(e) => e.stopPropagation()}>
                            <input
                              autoFocus
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") handleRenameNote(note.id, editTitle);
                                if (e.key === "Escape") setEditingId(null);
                              }}
                              className="glass-input"
                              style={{ padding: "4px 8px", fontSize: "13px", height: "30px", flex: 1 }}
                            />
                            <button onClick={() => handleRenameNote(note.id, editTitle)} className="icon-btn success">
                              <Check size={14} />
                            </button>
                            <button onClick={() => setEditingId(null)} className="icon-btn">
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", width: "100%" }}>
                            <h3 style={{ fontSize: "16px", fontWeight: 700, lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", flex: 1 }}>
                              {note.title}
                            </h3>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingId(note.id);
                                setEditingType("note");
                                setEditTitle(note.title);
                              }}
                              style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: "4px" }}
                            >
                              <Pencil size={12} />
                            </button>
                          </div>
                        )}
                      </div>
                      <p style={{ fontSize: "13px", color: "var(--text-secondary)", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                        {note.content.replace(/#+\s/g, "").substring(0, 100)}...
                      </p>
                    </div>
                    
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "16px", borderTop: "1px solid var(--border-color)", paddingTop: "12px" }}>
                      <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                        {new Date(note.created_at || "").toLocaleDateString()}
                      </span>
                      <button
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (confirm("노트를 삭제하시겠습니까?")) {
                            await deleteNote(note.id);
                            setNotes(prev => prev.filter(n => n.id !== note.id));
                          }
                        }}
                        style={{
                          background: "none",
                          border: "none",
                          color: "var(--text-muted)",
                          cursor: "pointer",
                          padding: "4px",
                          borderRadius: "4px",
                          display: "flex"
                        }}
                        onMouseOver={(e) => (e.currentTarget.style.color = "var(--error)")}
                        onMouseOut={(e) => (e.currentTarget.style.color = "var(--text-muted)")}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case "tasks":
        return (
          <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <h2 style={{ fontSize: "20px", fontWeight: 700 }}>🔄 AI 작업 큐</h2>
            <TaskQueueWidget tasks={tasks} />
          </div>
        );

      // Dashboard (default)
      default:
        return (
          <>
            {/* Stats */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, 1fr)",
                gap: "16px",
                marginBottom: "20px",
              }}
            >
              {stats.map((stat, idx) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className={`glass-card fade-in fade-in-delay-${idx + 1}`}
                    style={{ padding: "16px 20px" }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div>
                        <p style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "4px", textTransform: "uppercase", letterSpacing: "1px" }}>
                          {stat.label}
                        </p>
                        <p style={{ fontSize: "28px", fontWeight: 700 }}>{stat.value}</p>
                      </div>
                      <div
                        style={{
                          width: "40px",
                          height: "40px",
                          borderRadius: "12px",
                          background: `${stat.color}15`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Icon size={20} color={stat.color} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Main grid */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "20px",
                marginBottom: "20px",
              }}
            >
              <div className="fade-in fade-in-delay-2">
                <CalendarWidget schedules={schedules} />
              </div>
              <div className="fade-in fade-in-delay-3">
                <DDayWidget schedules={schedules} onDelete={handleDeleteSchedule} />
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "2fr 1fr",
                gap: "20px",
              }}
            >
              <div className="fade-in fade-in-delay-4" style={{ minHeight: "350px" }}>
                <ChatPanel
                  messages={chatMessages}
                  onSendMessage={handleSendMessage}
                  isLoading={chatLoading}
                  recordings={recordings}
                  notes={notes}
                />
              </div>
              <div className="fade-in fade-in-delay-5">
                <TaskQueueWidget tasks={tasks} />
              </div>
            </div>
          </>
        );
    }
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh" }}>
      <Sidebar activeTab={activeTab} onTabChange={setActiveTab} />

      {/* Main content */}
      <main
        style={{
          flex: 1,
          marginLeft: "240px",
          padding: "24px 28px",
        }}
      >
        {/* Top bar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "24px",
          }}
        >
          <div>
            <h2 style={{ fontSize: "22px", fontWeight: 700, letterSpacing: "-0.5px" }}>
              {activeTab === "dashboard" && "대시보드"}
              {activeTab === "chat" && "💬 AI 채팅"}
              {activeTab === "calendar" && "📅 일정 관리"}
              {activeTab === "recordings" && "🎙️ 수업 녹음"}
              {activeTab === "notes" && "📝 학습 노트"}
              {activeTab === "tasks" && "🔄 작업 큐"}
            </h2>
            <p suppressHydrationWarning style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "2px" }}>
              {new Date().toLocaleDateString("ko-KR", {
                year: "numeric",
                month: "long",
                day: "numeric",
                weekday: "long",
              })}
            </p>
          </div>

          {activeTab === "dashboard" && (
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                className="glow-btn"
                onClick={() => setActiveTab("chat")}
                style={{ fontSize: "13px", display: "flex", alignItems: "center", gap: "6px" }}
              >
                AI와 대화하기 <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>

        {renderContent()}
      </main>
    </div>
  );
}
