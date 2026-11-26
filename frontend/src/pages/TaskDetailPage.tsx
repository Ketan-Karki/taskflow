import { ChevronLeft, Info, Lock, Pencil, Search, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { ApiError } from "@/api/client";
import { useDeleteTask, useMembers, useTask, useUpdateTask } from "@/api/queries";
import { STATUSES, STATUS_LABELS, type Task, type TaskStatus } from "@/api/types";
import { Toolbar } from "@/components/Layout";
import { ConfirmDialog } from "@/components/Modal";
import { useToast } from "@/components/Toast";
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  Priority,
  Spinner,
  StatusDot,
  StatusLabel,
  errorMessage,
  formatDate,
  timeAgo,
} from "@/components/ui";
import { Select } from "@/components/Select";
import { TaskFormModal } from "@/features/tasks/TaskForm";

export function TaskDetailPage() {
  const taskId = Number(useParams().taskId);
  const task = useTask(taskId);

  const frame = (body: ReactNode) => (
    <>
      <Toolbar />
      <main className="page">{body}</main>
    </>
  );
  if (task.isLoading) return frame(<Spinner />);
  if (task.isError) {
    const notFound = task.error instanceof ApiError && task.error.status === 404;
    return frame(notFound ? (
      <EmptyState icon={Search} title="Task not found" action={<Link to="/projects">Back to projects</Link>}>
        It was deleted, or it belongs to a project you're not a member of.
      </EmptyState>
    ) : (
      <ErrorState error={task.error} onRetry={() => task.refetch()} />
    ));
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
      <Toolbar
        leading={
          <Link to={`/projects/${task.project_id}`} className="icon-btn" aria-label={`Back to ${task.project_name}`}>
            <ChevronLeft size={18} />
          </Link>
        }
        title={task.project_name}
      >
        {can_delete && (
          <button className="icon-btn" onClick={() => setModal("delete")} aria-label="Delete task" title="Delete task">
            <Trash2 size={16} />
          </button>
        )}
        {can_update && (
          <Button icon={Pencil} onClick={() => setModal("edit")} disabled={!members.data}>
            Edit
          </Button>
        )}
      </Toolbar>

      <main className="page">
        <div className="detail" style={{ paddingTop: 8 }}>
          <section className="stack" style={{ gap: 16 }}>
            <div className="row" style={{ alignItems: "flex-start", gap: 12 }}>
              <span style={{ paddingTop: 11 }}>
                <StatusDot status={task.status} />
              </span>
              <div className="stack" style={{ gap: 6 }}>
                <h1 className="large-title">{task.title}</h1>
                {task.is_overdue && (
                  <span>
                    <span className="badge badge-red">Overdue</span>
                  </span>
                )}
              </div>
            </div>
            <div className="panel panel-pad">
              {task.description ? (
                <p className="description">{task.description}</p>
              ) : (
                <p className="tertiary">No description</p>
              )}
            </div>
            {!can_update && (
              <p className="hint">
                <Lock size={13} /> Only the task's creator or assignee can change it.
              </p>
            )}
          </section>

          <aside className="inspector">
            <div className="panel">
              <dl className="props">
                <div className="props-row">
                  <dt>Status</dt>
                  <dd>
                    {can_update ? (
                      <Select
                        size="sm"
                        aria-label="Status"
                        value={task.status}
                        disabled={update.isPending}
                        onChange={(v) => changeStatus(v as TaskStatus)}
                        options={STATUSES.map((s) => ({
                          value: s,
                          label: STATUS_LABELS[s],
                          icon: <StatusDot status={s} />,
                        }))}
                      />
                    ) : (
                      <StatusLabel status={task.status} />
                    )}
                  </dd>
                </div>
                <div className="props-row">
                  <dt>Priority</dt>
                  <dd>
                    <Priority priority={task.priority} withLabel />
                  </dd>
                </div>
                <div className="props-row">
                  <dt>Assignee</dt>
                  <dd>
                    {task.assignee ? (
                      <>
                        <Avatar name={task.assignee.full_name} size="sm" />
                        <span className="truncate">{task.assignee.full_name}</span>
                      </>
                    ) : (
                      <span className="tertiary">Unassigned</span>
                    )}
                  </dd>
                </div>
                <div className="props-row">
                  <dt>Due</dt>
                  <dd>
                    <span className={task.is_overdue ? "due overdue" : ""}>{formatDate(task.due_date)}</span>
                  </dd>
                </div>
                <div className="props-row">
                  <dt>Created by</dt>
                  <dd className="truncate">{task.created_by.full_name}</dd>
                </div>
                <div className="props-row">
                  <dt>Created</dt>
                  <dd className="secondary">{timeAgo(task.created_at)}</dd>
                </div>
                <div className="props-row">
                  <dt>Updated</dt>
                  <dd className="secondary">{timeAgo(task.updated_at)}</dd>
                </div>
                {task.completed_at && (
                  <div className="props-row">
                    <dt>Completed</dt>
                    <dd className="secondary">{formatDate(task.completed_at)}</dd>
                  </div>
                )}
              </dl>
            </div>
            {can_update && !can_complete && task.status !== "completed" && (
              <p className="hint" style={{ padding: "0 4px" }}>
                <Info size={13} />
                To complete this task, give it an assignee, a description and a due date.
              </p>
            )}
          </aside>
        </div>
      </main>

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
