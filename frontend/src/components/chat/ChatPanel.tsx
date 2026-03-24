"use client";

import { useState, useRef, useEffect } from "react";
import { Send, Bot, User, Sparkles, Loader2, BookOpen, FileText, X } from "lucide-react";
import type { ChatMessage, Recording, Note, SelectedSource } from "@/lib/api";

interface ChatPanelProps {
  messages: ChatMessage[];
  onSendMessage: (message: string, selectedSources?: SelectedSource[]) => void;
  isLoading: boolean;
  fullScreen?: boolean;
  recordings?: Recording[];
  notes?: Note[];
}

export default function ChatPanel({ messages, onSendMessage, isLoading, fullScreen = false, recordings = [], notes = [] }: ChatPanelProps) {
  const [input, setInput] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedSources, setSelectedSources] = useState<SelectedSource[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    if (!input.trim() || isLoading) return;
    onSendMessage(input.trim(), selectedSources.length > 0 ? selectedSources : undefined);
    setInput("");
    setSelectedSources([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      if (showSuggestions && filteredSuggestions.length > 0) {
        // 첫 번째 제안 선택 (Optional)
      } else {
        e.preventDefault();
        handleSend();
      }
    }
    if (e.key === "Escape") {
      setShowSuggestions(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setInput(value);

    // '/'로 시작하거나 공백 뒤에 '/'가 있는 경우 제안 표시
    if (value.endsWith("/") || value.includes(" /")) {
      setShowSuggestions(true);
    } else {
      setShowSuggestions(false);
    }
  };

  const addSource = (source: SelectedSource) => {
    if (!selectedSources.find(s => s.id === source.id && s.source_type === source.source_type)) {
      setSelectedSources([...selectedSources, source]);
    }
    // '/' 입력 제거
    setInput(prev => prev.replace(/\/$/, "").replace(/\s\/$/, " ").trim());
    setShowSuggestions(false);
    inputRef.current?.focus();
  };

  const removeSource = (id: number, type: string) => {
    setSelectedSources(selectedSources.filter(s => !(s.id === id && s.source_type === type)));
  };

  const allSuggestions = [
    ...recordings.filter(r => r.status === "completed").map(r => ({ id: r.id, title: r.original_name, source_type: "recording" })),
    ...notes.map(n => ({ id: n.id, title: n.title, source_type: "note" }))
  ];

  const filteredSuggestions = allSuggestions; // 나중에 타이핑 필터링 추가 가능

  const containerStyle: React.CSSProperties = fullScreen
    ? {
        display: "flex",
        flexDirection: "column",
        height: "calc(100vh - 80px)",
        background: "transparent",
      }
    : {
        display: "flex",
        flexDirection: "column",
        height: "100%",
      };

  return (
    <div className={fullScreen ? "" : "glass-card"} style={{ ...containerStyle, padding: fullScreen ? "0" : "20px", position: "relative" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          marginBottom: "16px",
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: "28px",
            height: "28px",
            borderRadius: "8px",
            background: "var(--accent-gradient)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Sparkles size={14} color="white" />
        </div>
        <h3 style={{ fontSize: "15px", fontWeight: 600 }}>AI 채팅</h3>
        <div className="pulse-dot" style={{ marginLeft: "4px" }} />
      </div>

      {/* Messages */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
          paddingRight: "4px",
          minHeight: 0,
        }}
      >
        {messages.length === 0 && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              gap: "12px",
              color: "var(--text-muted)",
            }}
          >
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "16px",
                background: "var(--accent-gradient)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                opacity: 0.6,
              }}
            >
              <Bot size={28} color="white" />
            </div>
            <p style={{ fontSize: "14px", fontWeight: 500 }}>안녕하세요! 무엇을 도와드릴까요?</p>
            <p style={{ fontSize: "12px", opacity: 0.7 }}>'/'를 입력하여 특정 자료를 지정해 질문해보세요!</p>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "8px" }}>
              {[
                "📅 \"물리 수행평가 4월 20일 추가해줘\"",
                "📖 \"코안다 효과 설명해줘\"",
                "📝 \"수학 공부 계획 만들어줘\"",
              ].map((example, i) => (
                <button
                  key={i}
                  onClick={() => {
                    const msg = example.replace(/[📅📖📝] "/, "").replace(/"$/, "");
                    setInput(msg);
                    inputRef.current?.focus();
                  }}
                  style={{
                    padding: "8px 14px",
                    borderRadius: "8px",
                    border: "1px solid var(--border-color)",
                    background: "var(--bg-input)",
                    color: "var(--text-secondary)",
                    fontSize: "12px",
                    cursor: "pointer",
                    textAlign: "left",
                    transition: "all 0.2s ease",
                  }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLElement).style.borderColor = "var(--border-glow)";
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.borderColor = "var(--border-color)";
                  }}
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, idx) => (
          <div
            key={idx}
            style={{
              display: "flex",
              gap: "10px",
              alignItems: "flex-start",
              flexDirection: msg.role === "user" ? "row-reverse" : "row",
            }}
            className="fade-in"
          >
            <div
              style={{
                width: "28px",
                height: "28px",
                borderRadius: "8px",
                background: msg.role === "user" ? "var(--bg-input)" : "var(--accent-gradient)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              {msg.role === "user" ? (
                <User size={14} color="var(--text-secondary)" />
              ) : (
                <Bot size={14} color="white" />
              )}
            </div>
            <div
              style={{
                maxWidth: "80%",
                padding: "10px 14px",
                borderRadius: msg.role === "user" ? "12px 12px 4px 12px" : "12px 12px 12px 4px",
                background: msg.role === "user" ? "rgba(124, 92, 252, 0.15)" : "var(--bg-input)",
                border: `1px solid ${msg.role === "user" ? "rgba(124, 92, 252, 0.2)" : "var(--border-color)"}`,
                fontSize: "13px",
                lineHeight: "1.6",
                whiteSpace: "pre-wrap",
              }}
            >
              {msg.content}
              {/* RAG 출처 배지 */}
              {msg.role === "assistant" && msg.sources && msg.sources.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "6px",
                    marginTop: "10px",
                    paddingTop: "8px",
                    borderTop: "1px solid var(--border-color)",
                  }}
                >
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", width: "100%" }}>
                    📚 참고한 자료:
                  </span>
                  {msg.sources.map((src, si) => (
                    <span
                      key={si}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        padding: "3px 8px",
                        borderRadius: "6px",
                        background: src.source_type === "recording"
                          ? "rgba(59, 130, 246, 0.15)"
                          : src.source_type === "note"
                          ? "rgba(16, 185, 129, 0.15)"
                          : "rgba(124, 92, 252, 0.15)",
                        border: `1px solid ${
                          src.source_type === "recording"
                            ? "rgba(59, 130, 246, 0.3)"
                            : src.source_type === "note"
                            ? "rgba(16, 185, 129, 0.3)"
                            : "rgba(124, 92, 252, 0.3)"
                        }`,
                        fontSize: "11px",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {src.source_type === "recording" ? "🎙️" : src.source_type === "note" ? "📝" : "📄"}
                      {src.title}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {isLoading && (
          <div
            style={{
              display: "flex",
              gap: "10px",
              alignItems: "flex-start",
            }}
            className="fade-in"
          >
            <div
              style={{
                width: "28px",
                height: "28px",
                borderRadius: "8px",
                background: "var(--accent-gradient)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Bot size={14} color="white" />
            </div>
            <div
              style={{
                padding: "10px 14px",
                borderRadius: "12px 12px 12px 4px",
                background: "var(--bg-input)",
                border: "1px solid var(--border-color)",
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "13px",
                color: "var(--text-secondary)",
              }}
            >
              <Loader2 size={14} className="animate-spin" style={{ animation: "spin 1s linear infinite" }} />
              에이전트가 생각하고 도구를 사용하는 중입니다...
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Material Suggestions Popup */}
      {showSuggestions && (
        <div 
          className="glass-card fade-in"
          style={{
            position: "absolute",
            bottom: "80px",
            left: "20px",
            right: "20px",
            maxHeight: "200px",
            overflowY: "auto",
            zIndex: 100,
            padding: "8px",
            boxShadow: "0 10px 30px rgba(0,0,0,0.3)",
            border: "1px solid var(--accent-primary)"
          }}
        >
          <div style={{ padding: "8px", fontSize: "11px", color: "var(--accent-primary)", fontWeight: 700, textTransform: "uppercase" }}>대화에 포함할 자료 선택</div>
          {filteredSuggestions.length === 0 ? (
            <div style={{ padding: "12px", textAlign: "center", fontSize: "12px", color: "var(--text-muted)" }}>자료가 없습니다.</div>
          ) : (
            filteredSuggestions.map((s, i) => (
              <div
                key={i}
                onClick={() => addSource(s)}
                style={{
                  padding: "10px 12px",
                  borderRadius: "8px",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  transition: "background 0.2s"
                }}
                onMouseOver={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.05)")}
                onMouseOut={(e) => (e.currentTarget.style.background = "transparent")}
              >
                {s.source_type === "recording" ? <Bot size={16} color="var(--accent-primary)" /> : <FileText size={16} color="var(--success)" />}
                <span style={{ fontSize: "13px", flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.title}</span>
                <span style={{ fontSize: "10px", color: "var(--text-muted)", background: "rgba(255,255,255,0.1)", padding: "2px 6px", borderRadius: "4px" }}>
                  {s.source_type === "recording" ? "녹음" : "노트"}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Selected Sources Chips */}
      {selectedSources.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "8px", paddingLeft: "4px" }}>
          {selectedSources.map((s, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "4px",
                padding: "4px 10px",
                borderRadius: "20px",
                background: "var(--accent-gradient)",
                fontSize: "11px",
                color: "white",
                fontWeight: 600
              }}
            >
              {s.source_type === "recording" ? <Bot size={10} /> : <FileText size={10} />}
              {s.title}
              <X 
                size={12} 
                className="cursor-pointer" 
                onClick={() => removeSource(s.id, s.source_type)}
                style={{ marginLeft: "4px" }}
              />
            </div>
          ))}
        </div>
      )}

      {/* Input */}
      <div
        style={{
          display: "flex",
          gap: "8px",
          marginTop: "4px",
          flexShrink: 0,
        }}
      >
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder="메시지를 입력하세요 ( / 로 자료 지정)"
          style={{
            flex: 1,
            padding: "12px 16px",
            borderRadius: "12px",
            border: "1px solid var(--border-color)",
            background: "var(--bg-input)",
            color: "var(--text-primary)",
            fontSize: "13px",
            outline: "none",
            transition: "border-color 0.2s ease",
          }}
          onFocus={(e) => {
            (e.target as HTMLElement).style.borderColor = "var(--accent-primary)";
          }}
          onBlur={(e) => {
            setTimeout(() => setShowSuggestions(false), 200); // 팝업 클릭을 위해 약간 지연
            (e.target as HTMLElement).style.borderColor = "var(--border-color)";
          }}
        />
        <button
          onClick={handleSend}
          disabled={!input.trim() || isLoading}
          className="glow-btn"
          style={{
            padding: "12px 16px",
            display: "flex",
            alignItems: "center",
            gap: "6px",
            opacity: !input.trim() || isLoading ? 0.5 : 1,
            cursor: !input.trim() || isLoading ? "not-allowed" : "pointer",
          }}
        >
          <Send size={16} />
        </button>
      </div>
    </div>
  );
}
