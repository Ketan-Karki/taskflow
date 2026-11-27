import { AlarmClock, CheckCircle2, CircleDashed, Folder, Inbox, ListTodo, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

import { useDashboard, useProjects, useTasks } from "@/api/queries";
import { useAuth } from "@/auth/AuthContext";
import { Toolbar } from "@/components/Layout";
import {
  DueDate,
  EmptyState,
  ErrorState,
  Priority,
  ProgressRing,
  CountUp,
  Skeleton,
  StatusDot,
} from "@/components/ui";

interface TileProps {
  to: string;
  icon: LucideIcon;
  color: string;
  label: string;
  count: number;
  note?: string;
}

/** Reminders-style smart list: icon, count, label; opens the matching list. */
function Tile({ to, icon: Icon, color, label, count, note }: TileProps) {
  return (
    <Link to={to} className="tile" aria-label={`${label}: ${count}${note ? `, ${note}` : ""}`}>
      <span className="tile-icon" style={{ background: color }}>
        <Icon size={16} strokeWidth={2.4} />
      </span>
      <span className="tile-count">
        <CountUp value={count} />
      </span>
      <span className="tile-label">
        {label}
        {note && <small>{note}</small>}
      </span>
    </Link>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const stats = useDashboard();
  const myTasks = useTasks({ assignee_id: user!.id, status: ["todo", "in_progress"], sort: "due_date", size: 6 });
  const projects = useProjects({ size: 6, status: "active" });
  const s = stats.data;

  return (
    <>
      <Toolbar />
      <main className="page">
        <div className="page-head">
          <div className="page-head-text">
            <h1 className="large-title">Overview</h1>
            <p>
              {new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
            </p>
          </div>
        </div>

        {stats.isError ? (
          <ErrorState error={stats.error} onRetry={() => stats.refetch()} />
        ) : (
          <div className="tiles">
            {!s ? (
              <Skeleton height={76} count={6} />
            ) : (
              <>
                <Tile to="/my-tasks" icon={Inbox} color="var(--tile-brand)" label="Assigned to me" count={s.my_open_tasks} />
                <Tile to="/my-tasks?scope=all&overdue=1" icon={AlarmClock} color="var(--brick)" label="Overdue" count={s.overdue_tasks} />
                <Tile
                  to="/projects"
                  icon={Folder}
                  color="var(--slate)"
                  label="Projects"
                  count={s.total_projects}
                  note={`${s.active_projects} active`}
                />
                <Tile to="/my-tasks?scope=all" icon={ListTodo} color="var(--stone)" label="All tasks" count={s.total_tasks} />
                <Tile
                  to="/my-tasks?scope=all&status=pending"
                  icon={CircleDashed}
                  color="var(--ochre)"
                  label="Pending"
                  count={s.pending_tasks}
                  note={`${s.in_progress_tasks} in progress`}
                />
                <Tile
                  to="/my-tasks?scope=all&status=completed"
                  icon={CheckCircle2}
                  color="var(--moss)"
                  label="Completed"
                  count={s.completed_tasks}
                />
              </>
            )}
          </div>
        )}

        <div className="two-col section">
          <section aria-labelledby="mine">
            <div className="section-header">
              <h2 id="mine" className="title3">
                Up next for you
              </h2>
              <Link to="/my-tasks">Show all</Link>
            </div>
            <div className="panel">
              {myTasks.isLoading ? (
                <div className="panel-pad stack">
                  <Skeleton height={20} count={4} />
                </div>
              ) : myTasks.isError ? (
                <ErrorState error={myTasks.error} onRetry={() => myTasks.refetch()} />
              ) : myTasks.data!.data.length === 0 ? (
                <EmptyState icon={CheckCircle2} title="Nothing assigned to you">
                  Tasks someone assigns to you will appear here.
                </EmptyState>
              ) : (
                <div className="list">
                  {myTasks.data!.data.map((task) => (
                    <Link key={task.id} to={`/tasks/${task.id}`} className="list-row">
                      <StatusDot status={task.status} />
                      <span className="list-row-main">
                        <span className="truncate">{task.title}</span>
                        <span className="footnote secondary truncate">{task.project_name}</span>
                      </span>
                      <Priority priority={task.priority} />
                      <DueDate date={task.due_date} overdue={task.is_overdue} icon={false} />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section aria-labelledby="active-projects">
            <div className="section-header">
              <h2 id="active-projects" className="title3">
                Active projects
              </h2>
              <Link to="/projects">Show all</Link>
            </div>
            <div className="panel">
              {projects.isLoading ? (
                <div className="panel-pad stack">
                  <Skeleton height={20} count={4} />
                </div>
              ) : projects.isError ? (
                <ErrorState error={projects.error} onRetry={() => projects.refetch()} />
              ) : projects.data!.data.length === 0 ? (
                <EmptyState
                  icon={Folder}
                  title="No projects yet"
                  action={
                    <Link to="/projects" className="btn btn-primary">
                      New project
                    </Link>
                  }
                >
                  A project holds tasks and the people working on them.
                </EmptyState>
              ) : (
                <div className="list">
                  {projects.data!.data.map((p) => {
                    const { total, completed } = p.task_counts;
                    return (
                      <Link key={p.id} to={`/projects/${p.id}`} className="list-row">
                        <ProgressRing value={total ? completed / total : 0} />
                        <span className="list-row-main">
                          <span className="truncate">{p.name}</span>
                          <span className="footnote secondary">
                            {total === 0 ? "No tasks yet" : `${completed} of ${total} done`}
                          </span>
                        </span>
                        <span className="footnote secondary">
                          {p.member_count} {p.member_count === 1 ? "member" : "members"}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
