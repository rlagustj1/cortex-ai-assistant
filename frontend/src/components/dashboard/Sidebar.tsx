"use client";

import { Brain, Calendar, MessageSquare, Mic, FileText, LayoutDashboard, Settings, ListTodo } from "lucide-react";

interface SidebarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

const navItems = [
  { id: "dashboard", label: "대시보드", icon: LayoutDashboard },
  { id: "chat", label: "AI 채팅", icon: MessageSquare },
  { id: "calendar", label: "일정 관리", icon: Calendar },
  { id: "recordings", label: "녹음 분석", icon: Mic },
  { id: "notes", label: "노트", icon: FileText },
  { id: "tasks", label: "작업 큐", icon: ListTodo },
];

export default function Sidebar({ activeTab, onTabChange }: SidebarProps) {
  return (
    <aside
      style={{
        width: "240px",
        minHeight: "100vh",
        background: "var(--bg-secondary)",
        borderRight: "1px solid var(--border-color)",
        display: "flex",
        flexDirection: "column",
        padding: "0",
        position: "fixed",
        left: 0,
        top: 0,
        zIndex: 50,
      }}
    >
      {/* Logo */}
      <div
        style={{
          padding: "24px 20px",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          borderBottom: "1px solid var(--border-color)",
        }}
      >
        <div
          style={{
            width: "40px",
            height: "40px",
            borderRadius: "12px",
            background: "var(--accent-gradient)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 4px 14px rgba(124, 92, 252, 0.4)",
          }}
        >
          <Brain size={22} color="white" />
        </div>
        <div>
          <h1
            style={{
              fontSize: "16px",
              fontWeight: 700,
              letterSpacing: "-0.5px",
            }}
            className="gradient-text"
          >
            Cortex
          </h1>
          <p style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "1px" }}>
            AI 학습 비서
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav style={{ padding: "12px 10px", flex: 1, display: "flex", flexDirection: "column", gap: "4px" }}>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                padding: "10px 14px",
                borderRadius: "10px",
                border: "none",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: isActive ? 600 : 400,
                color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                background: isActive ? "rgba(124, 92, 252, 0.12)" : "transparent",
                transition: "all 0.2s ease",
                width: "100%",
                textAlign: "left",
              }}
              onMouseEnter={(e) => {
                if (!isActive) {
                  (e.target as HTMLElement).style.background = "rgba(255, 255, 255, 0.04)";
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  (e.target as HTMLElement).style.background = "transparent";
                }
              }}
            >
              <Icon size={18} color={isActive ? "#7c5cfc" : "var(--text-secondary)"} />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Bottom */}
      <div
        style={{
          padding: "16px 10px",
          borderTop: "1px solid var(--border-color)",
        }}
      >
        <button
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            padding: "10px 14px",
            borderRadius: "10px",
            border: "none",
            cursor: "pointer",
            fontSize: "13px",
            color: "var(--text-secondary)",
            background: "transparent",
            width: "100%",
            textAlign: "left",
            transition: "all 0.2s ease",
          }}
        >
          <Settings size={18} />
          설정
        </button>
      </div>
    </aside>
  );
}
