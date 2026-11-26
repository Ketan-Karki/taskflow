import { ArrowLeft, Columns3, List, ListChecks, Pencil, Plus, Search, Trash2, UserMinus, UserPlus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { ApiError } from "@/api/client";
import {
  useActivity,
  useAddMember,
  useCreateTask,
  useDeleteProject,
  useMembers,
  useProject,
  useRemoveMember,
  useTasks,
  useUpdateProject,
  useUpdateTask,
} from "@/api/queries";
import { STATUS_LABELS, type Activity, type Member, type Project, type TaskStatus } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import { ConfirmDialog } from "@/components/Modal";
import { useToast } from "@/components/Toast";
import {
  Alert,
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  Skeleton,
  Spinner,
  errorMessage,
  timeAgo,
} from "@/components/ui";
import { ProjectFormModal } from "@/features/projects/ProjectForm";
import { TaskBoard } from "@/features/tasks/TaskBoard";
import { EMPTY_FILTERS, TaskFilters, toTaskQuery, type FilterState } from "@/features/tasks/TaskFilters";
import { TaskFormModal } from "@/features/tasks/TaskForm";
import { TaskTable } from "@/features/tasks/TaskTable";
import { useDebounced } from "@/hooks/useDebounced";

type View = "board" | "list";

export function ProjectDetailPage() {
  const projectId = Number(useParams().projectId);
  const project = useProject(projectId);

  if (project.isLoading) return <Spinner />;
  if (project.isError) {
    const notFound = project.error instanceof ApiError && project.error.status === 404;
    return notFound ? (
      <EmptyState icon={Search} title="Project not found" action={<Link to="/projects">Back to projects</Link>}>
        It doesn't exist, or you're not a member of it.
      </EmptyState>
    ) : (
      <ErrorState error={project.error} onRetry={() => project.refetch()} />
    );
  }
  return <ProjectView project={project.data!} />;
}

function ProjectView({ project }: { project: Project }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const members = useMembers(project.id);
  const [view, setView] = useState<View>("board");
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<"task" | "edit" | "delete" | null>(null);
  const search = useDebounced(filters.search.trim());

  // The board shows every status side by side, so it ignores the status filter and loads a full page.
  const base = toTaskQuery(filters, user!.id, search);
  const query =
    view === "board"
      ? { ...base, project_id: project.id, status: undefined, size: 100, sort: "-priority" }
      : { ...base, project_id: project.id, page, size: 15 };
  const tasks = useTasks(query);

  const createTask = useCreateTask(project.id);
  const updateTask = useUpdateTask();
  const updateProject = useUpdateProject(project.id);
  const deleteProject = useDeleteProject();

  const onMove = (task: { id: number; title: string }, status: TaskStatus) =>
    updateTask.mutate(
      { id: task.id, body: { status } },
      {
        onSuccess: () => toast.success(`Moved to ${STATUS_LABELS[status]}`),
        onError: (err) => toast.error(errorMessage(err)),
      },
    );

  const filtered = Boolean(search || filters.priority || filters.assignee || (view === "list" && filters.status));
  const list = tasks.data?.data ?? [];

  return (
    <>
      <Link to="/projects" className="back-link">
        <ArrowLeft size={14} /> Projects
      </Link>
      <header className="page-header" style={{ marginTop: "var(--space-4)" }}>
        <div className="stack" style={{ maxWidth: 720 }}>
          <div className="row row-wrap">
            <span className="eyebrow">Project · owned by {project.owner.full_name}</span>
            {project.status === "archived" && <span className="badge">Archived</span>}
          </div>
          <h1 className="heading">{project.name}</h1>
          {project.description && <p className="lead">{project.description}</p>}
        </div>
        <div className="row row-wrap">
          {project.permissions.can_update && (
            <Button variant="ghost" icon={Pencil} onClick={() => setModal("edit")}>
              Edit
            </Button>
          )}
          {project.permissions.can_delete && (
            <Button variant="danger" icon={Trash2} onClick={() => setModal("delete")}>
              Delete
            </Button>
          )}
          {project.permissions.can_create_tasks && (
            <Button variant="primary" icon={Plus} onClick={() => setModal("task")} disabled={!members.data}>
              New task
            </Button>
          )}
        </div>
      </header>

      <div className="detail">
        <section>
          <div className="toolbar">
            <div className="segmented" role="group" aria-label="View">
              <button aria-pressed={view === "board"} onClick={() => setView("board")}>
                <Columns3 size={14} /> Board
              </button>
              <button aria-pressed={view === "list"} onClick={() => setView("list")}>
                <List size={14} /> List
              </button>
            </div>
            <TaskFilters
              value={filters}
              onChange={(f) => {
                setFilters(f);
                setPage(1);
              }}
              members={members.data}
              showStatus={view === "list"}
              showSort={view === "list"}
            />
            {tasks.isFetching && !tasks.isLoading && <span className="spinner spinner-sm" aria-label="Updating" />}
          </div>

          {tasks.isLoading ? (
            <Skeleton height={320} />
          ) : tasks.isError ? (
            <ErrorState error={tasks.error} onRetry={() => tasks.refetch()} />
          ) : list.length === 0 && !filtered && view === "list" ? (
            <EmptyState
              icon={ListChecks}
              title="No tasks yet"
              action={
                project.permissions.can_create_tasks && (
                  <Button variant="primary" icon={Plus} onClick={() => setModal("task")}>
                    Add a task
                  </Button>
                )
              }
            >
              Break the project into tasks and assign them to members.
            </EmptyState>
          ) : list.length === 0 && filtered ? (
            <EmptyState icon={Search} title="No tasks match these filters">
              <Button size="sm" variant="ghost" onClick={() => setFilters(EMPTY_FILTERS)}>
                Clear filters
              </Button>
            </EmptyState>
          ) : view === "board" ? (
            <>
              <TaskBoard tasks={list} onMove={onMove} />
              <p className="caption" style={{ marginTop: "var(--space-3)" }}>
                Drag a card to change its status. Only a task's creator or assignee can move it.
              </p>
            </>
          ) : (
            <>
              <TaskTable tasks={list} />
              <Pagination page={page} pages={tasks.data!.meta.pages} total={tasks.data!.meta.total} onChange={setPage} />
            </>
          )}
        </section>

        <aside className="stack">
          <MembersPanel project={project} members={members.data} loading={members.isLoading} />
          <ActivityPanel projectId={project.id} />
        </aside>
      </div>

      {modal === "task" && members.data && (
        <TaskFormModal
          members={members.data}
          onClose={() => setModal(null)}
          onSubmit={async (input) => {
            await createTask.mutateAsync(input);
            toast.success("Task created");
          }}
        />
      )}
      {modal === "edit" && (
        <ProjectFormModal
          project={project}
          onClose={() => setModal(null)}
          onSubmit={async (values) => {
            await updateProject.mutateAsync(values);
            toast.success("Project updated");
          }}
        />
      )}
      {modal === "delete" && (
        <ConfirmDialog
          title="Delete project?"
          message={
            <>
              <strong style={{ color: "var(--ink)" }}>{project.name}</strong> and its {project.task_counts.total} tasks
              will be permanently deleted.
            </>
          }
          confirmLabel="Delete project"
          loading={deleteProject.isPending}
          onClose={() => setModal(null)}
          onConfirm={() =>
            deleteProject.mutate(project.id, {
              onSuccess: () => {
                toast.success("Project deleted");
                navigate("/projects");
              },
              onError: (err) => toast.error(errorMessage(err)),
            })
          }
        />
      )}
    </>
  );
}

function MembersPanel({ project, members, loading }: { project: Project; members?: Member[]; loading: boolean }) {
  const toast = useToast();
  const add = useAddMember(project.id);
  const remove = useRemoveMember(project.id);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);
  const canManage = project.permissions.can_manage_members;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const value = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(value)) {
      setError("Enter a valid email");
      return;
    }
    add.mutate(value, {
      onSuccess: (m) => {
        setEmail("");
        toast.success(`${m.user.full_name} added`);
      },
      onError: (err) => setError(errorMessage(err)),
    });
  };

  return (
    <section className="card">
      <div className="row section-title">
        <h2 className="title">Members</h2>
        <span className="caption">{members?.length ?? project.member_count}</span>
      </div>
      {loading ? (
        <Skeleton height={36} count={3} />
      ) : (
        <div className="list">
          {members?.map((m) => (
            <div key={m.user.id} className="list-item">
              <Avatar name={m.user.full_name} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="label" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                  {m.user.full_name}
                </div>
                <div className="caption" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                  {m.user.email}
                </div>
              </div>
              {m.is_owner ? (
                <span className="badge badge-brand">Owner</span>
              ) : (
                canManage && (
                  <button className="icon-btn" aria-label={`Remove ${m.user.full_name}`} onClick={() => setRemoving(m)}>
                    <UserMinus size={16} />
                  </button>
                )
              )}
            </div>
          ))}
        </div>
      )}
      {canManage && (
        <form onSubmit={submit} className="stack" style={{ gap: "var(--space-2)", marginTop: "var(--space-3)" }} noValidate>
          <div className="row">
            <Input
              type="email"
              placeholder="teammate@company.com"
              aria-label="Member email"
              value={email}
              invalid={!!error}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button type="submit" size="sm" icon={UserPlus} loading={add.isPending} aria-label="Add member">
              Add
            </Button>
          </div>
          {error && <Alert>{error}</Alert>}
          <span className="caption">They need a TaskFlow account first.</span>
        </form>
      )}
      {removing && (
        <ConfirmDialog
          title="Remove member?"
          message={`${removing.user.full_name} will lose access to this project. Tasks assigned to them become unassigned.`}
          confirmLabel="Remove"
          loading={remove.isPending}
          onClose={() => setRemoving(null)}
          onConfirm={() =>
            remove.mutate(removing.user.id, {
              onSuccess: () => {
                toast.success(`${removing.user.full_name} removed`);
                setRemoving(null);
              },
              onError: (err) => toast.error(errorMessage(err)),
            })
          }
        />
      )}
    </section>
  );
}

function describe(a: Activity): string {
  const p = a.payload as Record<string, unknown>;
  const title = p.title ? `"${p.title}"` : "a task";
  switch (a.verb) {
    case "project.created":
      return "created the project";
    case "project.updated":
      return `updated the project (${(p.fields as string[]).join(", ")})`;
    case "member.added":
      return `added ${p.name}`;
    case "member.removed":
      return "removed a member";
    case "task.created":
      return `created ${title}`;
    case "task.deleted":
      return `deleted ${title}`;
    case "task.status_changed": {
      const change = (p.changes as Record<string, { to: string }>).status;
      return `moved ${title} to ${STATUS_LABELS[change.to as TaskStatus] ?? change.to}`;
    }
    case "task.updated":
      return `updated ${title} (${Object.keys(p.changes as object).join(", ").replace(/_id\b/g, "").replace(/_/g, " ")})`;
    default:
      return a.verb;
  }
}

function ActivityPanel({ projectId }: { projectId: number }) {
  const activity = useActivity(projectId);
  return (
    <section className="card">
      <h2 className="title section-title">Activity</h2>
      {activity.isLoading ? (
        <Skeleton height={28} count={4} />
      ) : activity.isError ? (
        <p className="caption">Couldn't load activity.</p>
      ) : activity.data!.data.length === 0 ? (
        <p className="caption">No activity yet.</p>
      ) : (
        <ol className="timeline" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {activity.data!.data.map((a) => (
            <li key={a.id} className="timeline-item">
              <Avatar name={a.actor?.full_name ?? "?"} size="sm" />
              <div>
                <span style={{ color: "var(--ink)" }}>{a.actor?.full_name ?? "Someone"}</span>{" "}
                <span className="muted">{describe(a)}</span>
                <div className="caption subtle">{timeAgo(a.created_at)}</div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
