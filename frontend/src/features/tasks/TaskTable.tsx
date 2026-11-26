import { useNavigate } from "react-router-dom";

import type { Task } from "@/api/types";
import { Avatar, DueDate, Priority, StatusLabel } from "@/components/ui";

export function TaskTable({ tasks, showProject = false }: { tasks: Task[]; showProject?: boolean }) {
  const navigate = useNavigate();
  return (
    <div className="panel" style={{ overflowX: "auto" }}>
      <table className="table">
        <thead>
          <tr>
            <th>Title</th>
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
              aria-label={`Open ${t.title}`}
            >
              <td style={{ fontWeight: 500 }}>{t.title}</td>
              {showProject && <td className="hide-sm secondary">{t.project_name}</td>}
              <td>
                <StatusLabel status={t.status} />
              </td>
              <td>
                <Priority priority={t.priority} withLabel />
              </td>
              <td className="hide-sm">
                {t.assignee ? (
                  <span className="row">
                    <Avatar name={t.assignee.full_name} size="sm" /> {t.assignee.full_name}
                  </span>
                ) : (
                  <span className="tertiary">Unassigned</span>
                )}
              </td>
              <td className="hide-sm">
                <DueDate date={t.due_date} overdue={t.is_overdue} icon={false} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
