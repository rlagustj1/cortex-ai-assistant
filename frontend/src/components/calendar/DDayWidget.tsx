"use client";

import { Clock, Trash2 } from "lucide-react";
import type { Schedule } from "@/lib/api";

interface DDayWidgetProps {
  schedules: Schedule[];
  onDelete?: (id: number) => void;
}

export default function DDayWidget({ schedules, onDelete }: DDayWidgetProps) {
  // Filter future / today schedules and sort by date
  const upcoming = schedules
    .filter((s) => s.d_day !== null && s.d_day >= 0)
    .sort((a, b) => (a.d_day ?? 0) - (b.d_day ?? 0))
    .slice(0, 6);

  const categoryEmojis: Record<string, string> = {
    exam: "📝",
    assignment: "📋",
    presentation: "🎤",
    study: "📖",
    general: "📌",
  };

  const getDDayColor = (dDay: number) => {
    if (dDay === 0) return "#f87171";
    if (dDay <= 3) return "#fbbf24";
    if (dDay <= 7) return "#fb923c";
    return "var(--accent-primary)";
  };

  return (
    <div className="glass-card" style={{ padding: "20px", height: "100%" }}>
      <h3
        style={{
          fontSize: "15px",
          fontWeight: 600,
          marginBottom: "16px",
          display: "flex",
          alignItems: "center",
          gap: "8px",
        }}
      >
        <Clock size={16} color="var(--accent-primary)" />
        D-Day 일정
      </h3>

      {upcoming.length === 0 ? (
        <div
          style={{
            textAlign: "center",
            padding: "30px 0",
            color: "var(--text-muted)",
            fontSize: "13px",
          }}
        >
          <p>등록된 일정이 없습니다</p>
          <p style={{ fontSize: "11px", marginTop: "4px" }}>AI 채팅으로 일정을 추가해보세요</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {upcoming.map((schedule) => (
            <div
              key={schedule.id}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "10px 12px",
                borderRadius: "10px",
                background: "var(--bg-input)",
                border: "1px solid var(--border-color)",
                transition: "all 0.2s ease",
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLElement).style.borderColor = "var(--border-glow)";
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLElement).style.borderColor = "var(--border-color)";
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flex: 1 }}>
                <span style={{ fontSize: "16px" }}>
                  {categoryEmojis[schedule.category] || categoryEmojis.general}
                </span>
                <div>
                  <p style={{ fontSize: "13px", fontWeight: 500 }}>{schedule.title}</p>
                  <p style={{ fontSize: "11px", color: "var(--text-muted)" }}>{schedule.date}</p>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span
                  style={{
                    fontSize: "13px",
                    fontWeight: 700,
                    color: getDDayColor(schedule.d_day ?? 0),
                    minWidth: "45px",
                    textAlign: "right",
                  }}
                >
                  {schedule.d_day === 0 ? "D-Day" : `D-${schedule.d_day}`}
                </span>
                {onDelete && (
                  <button
                    onClick={() => onDelete(schedule.id)}
                    style={{
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      color: "var(--text-muted)",
                      padding: "4px",
                      borderRadius: "4px",
                      display: "flex",
                      transition: "color 0.2s",
                    }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--error)"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = "var(--text-muted)"; }}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
