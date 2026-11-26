import { useNavigate } from "react-router-dom";

import type { Task } from "@/api/types";
import { Avatar, PriorityBadge, StatusBadge, formatDate } from "@/components/ui";

export function TaskTable({ tasks, showProject = false }: { tasks: Task[]; showProject?: boolean }) {
  const navigate = useNavigate();
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Task</th>
            {showProject && <th className="hide-sm">Project</th>}
            <th>Status</th>
            <th>Priority</th>
            <th className="hide-sm">Assignee</th>
            <th className="hide-sm">Due</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((t) => (
            <tr
              key={t.id}
              onClick={() => navigate(`/tasks/${t.id}`)}
              onKeyDown={(e) => e.key === "Enter" && navigate(`/tasks/${t.id}`)}
              tabIndex={0}
            >
              <td>{t.title}</td>
              {showProject && <td className="hide-sm muted">{t.project_name}</td>}
              <td>
                <StatusBadge status={t.status} />
              </td>
              <td>
                <PriorityBadge priority={t.priority} />
              </td>
              <td className="hide-sm">
                {t.assignee ? (
                  <span className="row">
                    <Avatar name={t.assignee.full_name} size="sm" /> {t.assignee.full_name}
                  </span>
                ) : (
                  <span className="subtle">Unassigned</span>
                )}
              </td>
              <td className="hide-sm" style={t.is_overdue ? { color: "var(--signal-danger)" } : undefined}>
                {t.is_overdue ? "Overdue · " : ""}
                {formatDate(t.due_date)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
