import { ArrowLeft, Info, Pencil, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { ApiError } from "@/api/client";
import { useDeleteTask, useMembers, useTask, useUpdateTask } from "@/api/queries";
import { STATUSES, STATUS_LABELS, type Task, type TaskStatus } from "@/api/types";
import { ConfirmDialog } from "@/components/Modal";
import { useToast } from "@/components/Toast";
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  PriorityBadge,
  Spinner,
  StatusBadge,
  errorMessage,
  formatDate,
  timeAgo,
} from "@/components/ui";
import { Select } from "@/components/Select";
import { TaskFormModal } from "@/features/tasks/TaskForm";

export function TaskDetailPage() {
  const taskId = Number(useParams().taskId);
  const task = useTask(taskId);

  if (task.isLoading) return <Spinner />;
  if (task.isError) {
    const notFound = task.error instanceof ApiError && task.error.status === 404;
    return notFound ? (
      <EmptyState icon={Search} title="Task not found" action={<Link to="/projects">Back to projects</Link>}>
        It was deleted, or it belongs to a project you're not a member of.
      </EmptyState>
    ) : (
      <ErrorState error={task.error} onRetry={() => task.refetch()} />
    );
  }
  return <TaskView task={task.data!} />;
}

function TaskView({ task }: { task: Task }) {
  const toast = useToast();
  const navigate = useNavigate();
  const members = useMembers(task.project_id);
  const update = useUpdateTask();
  const remove = useDeleteTask();
  const [modal, setModal] = useState<"edit" | "delete" | null>(null);
  const { can_update, can_delete, can_complete } = task.permissions;

  const changeStatus = (status: TaskStatus) =>
    update.mutate(
      { id: task.id, body: { status } },
      {
        onSuccess: () => toast.success(`Status set to ${STATUS_LABELS[status]}`),
        onError: (err) => toast.error(errorMessage(err)),
      },
    );

  return (
    <>
      <Link to={`/projects/${task.project_id}`} className="back-link">
        <ArrowLeft size={14} /> {task.project_name}
      </Link>

      <header className="page-header" style={{ marginTop: "var(--space-4)" }}>
        <div className="stack" style={{ maxWidth: 760 }}>
          <div className="row row-wrap">
            <span className="eyebrow">Task #{task.id}</span>
            <StatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
            {task.is_overdue && <span className="badge badge-overdue">Overdue</span>}
          </div>
          <h1 className="heading">{task.title}</h1>
        </div>
        <div className="row row-wrap">
          {can_update && (
            <Button variant="ghost" icon={Pencil} onClick={() => setModal("edit")} disabled={!members.data}>
              Edit
            </Button>
          )}
          {can_delete && (
            <Button variant="danger" icon={Trash2} onClick={() => setModal("delete")}>
              Delete
            </Button>
          )}
        </div>
      </header>

      <div className="detail">
        <section className="card">
          <h2 className="eyebrow" style={{ marginBottom: "var(--space-3)" }}>
            Description
          </h2>
          {task.description ? (
            <p className="description" style={{ margin: 0 }}>
              {task.description}
            </p>
          ) : (
            <p className="subtle" style={{ margin: 0 }}>
              No description.
            </p>
          )}
          {!can_update && (
            <>
              <hr className="divider" />
              <p className="caption row" style={{ margin: 0 }}>
                <Info size={14} /> Only the task's creator or assignee can change it.
              </p>
            </>
          )}
        </section>

        <aside className="card">
          <dl className="props" style={{ margin: 0 }}>
            <dt>Status</dt>
            <dd>
              {can_update ? (
                <Select
                  size="sm"
                  aria-label="Change status"
                  value={task.status}
                  disabled={update.isPending}
                  onChange={(v) => changeStatus(v as TaskStatus)}
                  options={STATUSES.map((s) => ({
                    value: s,
                    label: STATUS_LABELS[s],
                    icon: <span className={`status-dot status-dot-${s}`} aria-hidden />,
                  }))}
                />
              ) : (
                <StatusBadge status={task.status} />
              )}
            </dd>
            <dt>Priority</dt>
            <dd>
              <PriorityBadge priority={task.priority} />
            </dd>
            <dt>Assignee</dt>
            <dd>
              {task.assignee ? (
                <span className="row">
                  <Avatar name={task.assignee.full_name} size="sm" /> {task.assignee.full_name}
                </span>
              ) : (
                <span className="subtle">Unassigned</span>
              )}
            </dd>
            <dt>Due</dt>
            <dd style={task.is_overdue ? { color: "var(--signal-danger)" } : undefined}>{formatDate(task.due_date)}</dd>
            <dt>Created by</dt>
            <dd>{task.created_by.full_name}</dd>
            <dt>Created</dt>
            <dd className="caption">{timeAgo(task.created_at)}</dd>
            <dt>Updated</dt>
            <dd className="caption">{timeAgo(task.updated_at)}</dd>
            {task.completed_at && (
              <>
                <dt>Completed</dt>
                <dd className="caption">{formatDate(task.completed_at)}</dd>
              </>
            )}
          </dl>
          {can_update && !can_complete && task.status !== "completed" && (
            <p className="caption row" style={{ marginTop: "var(--space-4)", marginBottom: 0, alignItems: "flex-start" }}>
              <Info size={14} style={{ flex: "none", marginTop: 2 }} />
              To complete this task it needs an assignee, a description and a due date.
            </p>
          )}
        </aside>
      </div>

      {modal === "edit" && members.data && (
        <TaskFormModal
          task={task}
          members={members.data}
          onClose={() => setModal(null)}
          onSubmit={async (input) => {
            await update.mutateAsync({ id: task.id, body: input });
            toast.success("Task updated");
          }}
        />
      )}
      {modal === "delete" && (
        <ConfirmDialog
          title="Delete task?"
          message={`"${task.title}" will be permanently deleted.`}
          confirmLabel="Delete task"
          loading={remove.isPending}
          onClose={() => setModal(null)}
          onConfirm={() =>
            remove.mutate(task, {
              onSuccess: () => {
                toast.success("Task deleted");
                navigate(`/projects/${task.project_id}`);
              },
              onError: (err) => toast.error(errorMessage(err)),
            })
          }
        />
      )}
    </>
  );
}
