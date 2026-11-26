import { CalendarClock, FolderKanban, ListChecks } from "lucide-react";
import { Link } from "react-router-dom";

import { useDashboard, useProjects, useTasks } from "@/api/queries";
import { useAuth } from "@/auth/AuthContext";
import { EmptyState, ErrorState, PriorityBadge, Skeleton, StatusBadge, formatDate } from "@/components/ui";

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="card">
      <span className="eyebrow">{label}</span>
      <div className="stat-value">{value}</div>
      {hint && <span className="caption">{hint}</span>}
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const stats = useDashboard();
  const myTasks = useTasks({ assignee_id: user!.id, status: ["todo", "in_progress"], sort: "due_date", size: 6 });
  const projects = useProjects({ size: 4, status: "active" });

  const s = stats.data;
  const completion = s && s.total_tasks ? Math.round((s.completed_tasks / s.total_tasks) * 100) : 0;

  return (
    <>
      <header className="page-header">
        <div className="stack">
          <span className="eyebrow">Dashboard</span>
          <h1 className="display">Good to see you, {user!.full_name.split(" ")[0]}.</h1>
          <p className="lead">
            {s ? (
              <>
                You have <span style={{ color: "var(--ink)" }}>{s.my_open_tasks} open tasks</span>
                {s.overdue_tasks > 0 && (
                  <>
                    {" "}and your projects have <span style={{ color: "var(--signal-danger)" }}>{s.overdue_tasks} overdue</span>
                  </>
                )}
                .
              </>
            ) : (
              "Here's how your projects are doing."
            )}
          </p>
        </div>
      </header>

      {stats.isError ? (
        <ErrorState error={stats.error} onRetry={() => stats.refetch()} />
      ) : (
        <div className="stats">
          {!s ? (
            <Skeleton height={124} count={5} />
          ) : (
            <>
              <Stat label="Total projects" value={s.total_projects} />
              <Stat label="Active projects" value={s.active_projects} hint={`${s.total_projects - s.active_projects} archived`} />
              <Stat label="Total tasks" value={s.total_tasks} />
              <Stat label="Completed" value={s.completed_tasks} hint={`${completion}% of all tasks`} />
              <Stat label="Pending" value={s.pending_tasks} hint={`${s.todo_tasks} todo · ${s.in_progress_tasks} in progress`} />
            </>
          )}
        </div>
      )}

      {s && s.total_tasks > 0 && (
        <div className="card" style={{ marginTop: "var(--space-4)" }}>
          <div className="row" style={{ marginBottom: "var(--space-2)" }}>
            <span className="label">Overall completion</span>
            <span className="spacer" />
            <span className="caption">{completion}%</span>
          </div>
          <div className="progress" role="progressbar" aria-valuenow={completion} aria-valuemin={0} aria-valuemax={100}>
            <div style={{ width: `${completion}%` }} />
          </div>
        </div>
      )}

      <div className="grid-2 section">
        <section className="card">
          <div className="row section-title">
            <h2 className="title">Assigned to me</h2>
            <span className="spacer" />
            <Link to="/my-tasks" className="label">View all</Link>
          </div>
          {myTasks.isLoading ? (
            <Skeleton height={44} count={4} />
          ) : myTasks.isError ? (
            <ErrorState error={myTasks.error} onRetry={() => myTasks.refetch()} />
          ) : myTasks.data!.data.length === 0 ? (
            <EmptyState icon={ListChecks} title="Nothing on your plate">
              Tasks assigned to you will show up here.
            </EmptyState>
          ) : (
            <div className="list">
              {myTasks.data!.data.map((task) => (
                <Link key={task.id} to={`/tasks/${task.id}`} className="list-item">
                  <span className="list-item-title">{task.title}</span>
                  <PriorityBadge priority={task.priority} />
                  <span className={`caption hide-sm ${task.is_overdue ? "" : ""}`} style={task.is_overdue ? { color: "var(--signal-danger)" } : undefined}>
                    <CalendarClock size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
                    {task.is_overdue ? "Overdue · " : ""}
                    {formatDate(task.due_date)}
                  </span>
                  <StatusBadge status={task.status} />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="row section-title">
            <h2 className="title">Active projects</h2>
            <span className="spacer" />
            <Link to="/projects" className="label">All projects</Link>
          </div>
          {projects.isLoading ? (
            <Skeleton height={44} count={4} />
          ) : projects.isError ? (
            <ErrorState error={projects.error} onRetry={() => projects.refetch()} />
          ) : projects.data!.data.length === 0 ? (
            <EmptyState icon={FolderKanban} title="No projects yet" action={<Link to="/projects" className="btn btn-primary">Create project</Link>}>
              Create a project to start tracking work.
            </EmptyState>
          ) : (
            <div className="list">
              {projects.data!.data.map((p) => {
                const pct = p.task_counts.total ? Math.round((p.task_counts.completed / p.task_counts.total) * 100) : 0;
                return (
                  <Link key={p.id} to={`/projects/${p.id}`} className="list-item">
                    <span className="list-item-title">{p.name}</span>
                    <span className="caption">
                      {p.task_counts.completed}/{p.task_counts.total} done
                    </span>
                    <div className="progress" style={{ width: 80 }} aria-label={`${pct}% complete`}>
                      <div style={{ width: `${pct}%` }} />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
