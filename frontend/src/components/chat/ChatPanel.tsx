"use client";

import { useState, useRef, useEffect } from "react";
import { Send, Bot, User, Sparkles, Loader2 } from "lucide-react";
import type { ChatMessage } from "@/lib/api";

interface ChatPanelProps {
  messages: ChatMessage[];
  onSendMessage: (message: string) => void;
  isLoading: boolean;
  fullScreen?: boolean;
}

export default function ChatPanel({ messages, onSendMessage, isLoading, fullScreen = false }: ChatPanelProps) {
  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    if (!input.trim() || isLoading) return;
    onSendMessage(input.trim());
    setInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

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
    <div className={fullScreen ? "" : "glass-card"} style={{ ...containerStyle, padding: fullScreen ? "0" : "20px" }}>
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

      {/* Input */}
      <div
        style={{
          display: "flex",
          gap: "8px",
          marginTop: "12px",
          flexShrink: 0,
        }}
      >
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="메시지를 입력하세요..."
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
