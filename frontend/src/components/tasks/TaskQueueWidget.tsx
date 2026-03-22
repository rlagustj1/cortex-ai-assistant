"use client";

import { CheckCircle2, Clock, AlertCircle, Loader2, ListTodo } from "lucide-react";
import type { TaskItem } from "@/lib/api";

interface TaskQueueWidgetProps {
  tasks: TaskItem[];
}

export default function TaskQueueWidget({ tasks }: TaskQueueWidgetProps) {
  const statusConfig: Record<string, { icon: React.ReactNode; badge: string; color: string }> = {
    pending: {
      icon: <Clock size={14} />,
      badge: "badge-warning",
      color: "var(--warning)",
    },
    running: {
      icon: <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />,
      badge: "badge-running",
      color: "var(--accent-primary)",
    },
    completed: {
      icon: <CheckCircle2 size={14} />,
      badge: "badge-success",
      color: "var(--success)",
    },
    failed: {
      icon: <AlertCircle size={14} />,
      badge: "badge-error",
      color: "var(--error)",
    },
  };

  const statusLabel: Record<string, string> = {
    pending: "대기 중",
    running: "진행 중",
    completed: "완료",
    failed: "실패",
  };

  // Show most recent tasks
  const displayTasks = tasks.slice(-5).reverse();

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
        <ListTodo size={16} color="var(--accent-primary)" />
        AI 작업 현황
        {tasks.filter((t) => t.status === "running").length > 0 && (
          <span className="badge badge-running" style={{ marginLeft: "auto" }}>
            {tasks.filter((t) => t.status === "running").length}개 진행 중
          </span>
        )}
      </h3>

      {displayTasks.length === 0 ? (
        <div
          style={{
            textAlign: "center",
            padding: "30px 0",
            color: "var(--text-muted)",
            fontSize: "13px",
          }}
        >
          <p>현재 진행 중인 작업이 없습니다</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {displayTasks.map((task) => {
            const config = statusConfig[task.status] || statusConfig.pending;
            return (
              <div
                key={task.id}
                style={{
                  padding: "10px 12px",
                  borderRadius: "10px",
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-color)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: task.status === "running" ? "8px" : "0",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ color: config.color }}>{config.icon}</span>
                    <span style={{ fontSize: "12px", fontWeight: 500 }}>{task.description}</span>
                  </div>
                  <span className={`badge ${config.badge}`}>
                    {statusLabel[task.status] || task.status}
                  </span>
                </div>
                {task.status === "running" && (
                  <div className="progress-bar">
                    <div className="progress-fill" style={{ width: `${task.progress}%` }} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
