"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  isSameMonth,
  isSameDay,
  isToday,
} from "date-fns";
import { ko } from "date-fns/locale";
import type { Schedule } from "@/lib/api";

interface CalendarWidgetProps {
  schedules: Schedule[];
  onDateClick?: (date: Date) => void;
}

export default function CalendarWidget({ schedules, onDateClick }: CalendarWidgetProps) {
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(monthStart);
  const calStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const calEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

  const days: Date[] = [];
  let day = calStart;
  while (day <= calEnd) {
    days.push(day);
    day = addDays(day, 1);
  }

  const weekDays = ["일", "월", "화", "수", "목", "금", "토"];

  const getSchedulesForDate = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return schedules.filter((s) => s.date === dateStr);
  };

  const categoryColors: Record<string, string> = {
    exam: "#f87171",
    assignment: "#fbbf24",
    presentation: "#60a5fa",
    general: "#7c5cfc",
  };

  return (
    <div className="glass-card" style={{ padding: "20px", height: "100%" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "16px",
        }}
      >
        <h3
          style={{
            fontSize: "15px",
            fontWeight: 600,
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          📅 {format(currentMonth, "yyyy년 M월", { locale: ko })}
        </h3>
        <div style={{ display: "flex", gap: "4px" }}>
          <button
            onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-color)",
              borderRadius: "8px",
              padding: "6px",
              cursor: "pointer",
              color: "var(--text-secondary)",
              display: "flex",
              alignItems: "center",
            }}
          >
            <ChevronLeft size={14} />
          </button>
          <button
            onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-color)",
              borderRadius: "8px",
              padding: "6px",
              cursor: "pointer",
              color: "var(--text-secondary)",
              display: "flex",
              alignItems: "center",
            }}
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {/* Week days header */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7, 1fr)",
          gap: "2px",
          marginBottom: "4px",
        }}
      >
        {weekDays.map((wd, i) => (
          <div
            key={wd}
            style={{
              textAlign: "center",
              fontSize: "11px",
              fontWeight: 600,
              color: i === 0 ? "#f87171" : i === 6 ? "#60a5fa" : "var(--text-muted)",
              padding: "4px 0",
            }}
          >
            {wd}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7, 1fr)",
          gap: "2px",
        }}
      >
        {days.map((d, idx) => {
          const daySchedules = getSchedulesForDate(d);
          const inMonth = isSameMonth(d, currentMonth);
          const today = isToday(d);

          return (
            <button
              key={idx}
              onClick={() => onDateClick?.(d)}
              style={{
                aspectRatio: "1",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "2px",
                borderRadius: "8px",
                border: "none",
                cursor: "pointer",
                fontSize: "12px",
                fontWeight: today ? 700 : 400,
                color: !inMonth
                  ? "var(--text-muted)"
                  : today
                  ? "white"
                  : "var(--text-primary)",
                background: today
                  ? "var(--accent-primary)"
                  : "transparent",
                transition: "all 0.15s ease",
                position: "relative",
              }}
              onMouseEnter={(e) => {
                if (!today) (e.currentTarget as HTMLElement).style.background = "var(--bg-input)";
              }}
              onMouseLeave={(e) => {
                if (!today) (e.currentTarget as HTMLElement).style.background = "transparent";
              }}
            >
              {format(d, "d")}
              {daySchedules.length > 0 && (
                <div style={{ display: "flex", gap: "2px" }}>
                  {daySchedules.slice(0, 3).map((s, i) => (
                    <div
                      key={i}
                      style={{
                        width: "4px",
                        height: "4px",
                        borderRadius: "50%",
                        background: categoryColors[s.category] || categoryColors.general,
                      }}
                    />
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
