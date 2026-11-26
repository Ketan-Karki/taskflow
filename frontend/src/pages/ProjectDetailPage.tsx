import { ChevronLeft, Columns3, List, ListChecks, Pencil, Plus, Search, Trash2, UserMinus, UserPlus } from "lucide-react";
import { useState, type ReactNode } from "react";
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
import { SegmentedControl } from "@/components/SegmentedControl";
import { Toolbar } from "@/components/Layout";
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

  const frame = (body: ReactNode) => (
    <>
      <Toolbar />
      <main className="page">{body}</main>
    </>
  );
  if (project.isLoading) return frame(<Spinner />);
  if (project.isError) {
    const notFound = project.error instanceof ApiError && project.error.status === 404;
    return frame(notFound ? (
      <EmptyState icon={Search} title="Project not found" action={<Link to="/projects">Back to projects</Link>}>
        It doesn't exist, or you're not a member of it.
      </EmptyState>
    ) : (
      <ErrorState error={project.error} onRetry={() => project.refetch()} />
    ));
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
      <Toolbar
        leading={
          <Link to="/projects" className="icon-btn" aria-label="All projects">
            <ChevronLeft size={18} />
          </Link>
        }
        title={project.name}
      >
        <SegmentedControl
          aria-label="View"
          className="hide-sm"
          value={view}
          onChange={setView}
          options={[
            { value: "board", label: "Board view", icon: <Columns3 size={15} />, iconOnly: true },
            { value: "list", label: "List view", icon: <List size={15} />, iconOnly: true },
          ]}
        />
        {project.permissions.can_update && (
          <button className="icon-btn" onClick={() => setModal("edit")} aria-label="Edit project" title="Edit project">
            <Pencil size={16} />
          </button>
        )}
        {project.permissions.can_delete && (
          <button className="icon-btn" onClick={() => setModal("delete")} aria-label="Delete project" title="Delete project">
            <Trash2 size={16} />
          </button>
        )}
        {project.permissions.can_create_tasks && (
          <Button variant="primary" icon={Plus} onClick={() => setModal("task")} disabled={!members.data}>
            New task
          </Button>
        )}
      </Toolbar>

      <main className="page">
        <div className="page-head">
          <div className="page-head-text">
            <h1 className="large-title" style={{ color: "var(--tint)" }}>
              {project.name}
            </h1>
            {project.description && <p>{project.description}</p>}
            <p className="footnote">
              {project.permissions.can_update ? "You own this project" : `Owned by ${project.owner.full_name}`}
              {project.status === "archived" && ", archived"}
            </p>
          </div>
        </div>

      <div className="detail">
        <section aria-label="Tasks">
          <div className="filters">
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
            <EmptyState
              icon={Search}
              title="No matching tasks"
              action={
                <Button size="sm" onClick={() => setFilters(EMPTY_FILTERS)}>
                  Clear filters
                </Button>
              }
            />
          ) : view === "board" ? (
            <>
              <TaskBoard tasks={list} onMove={onMove} />
              <p className="footnote tertiary" style={{ marginTop: 10, paddingLeft: 4 }}>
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

        <aside className="inspector">
          <MembersPanel project={project} members={members.data} loading={members.isLoading} />
          <ActivityPanel projectId={project.id} />
        </aside>
      </div>
      </main>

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
    <section aria-labelledby="members-title">
      <div className="section-header">
        <h2 id="members-title" className="title3">
          Members
        </h2>
        <span className="footnote secondary">{members?.length ?? project.member_count}</span>
      </div>
      <div className="panel">
        {loading ? (
          <div className="panel-pad stack">
            <Skeleton height={28} count={3} />
          </div>
        ) : (
          <div className="list">
            {members?.map((m) => (
              <div key={m.user.id} className="list-row has-leading">
                <Avatar name={m.user.full_name} />
                <span className="list-row-main">
                  <span className="truncate">{m.user.full_name}</span>
                  <span className="footnote secondary truncate">{m.user.email}</span>
                </span>
                {m.is_owner ? (
                  <span className="badge">Owner</span>
                ) : (
                  canManage && (
                    <button
                      className="icon-btn"
                      aria-label={`Remove ${m.user.full_name}`}
                      title="Remove from project"
                      onClick={() => setRemoving(m)}
                    >
                      <UserMinus size={15} />
                    </button>
                  )
                )}
              </div>
            ))}
          </div>
        )}
        {canManage && (
          <form onSubmit={submit} className="stack" style={{ gap: 8, padding: "10px 14px 12px", borderTop: "0.5px solid var(--separator)" }} noValidate>
            <div className="row">
              <Input
                type="email"
                placeholder="Add by email"
                aria-label="Email of the person to add"
                value={email}
                invalid={!!error}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Button type="submit" icon={UserPlus} loading={add.isPending}>
                Add
              </Button>
            </div>
            {error ? <Alert>{error}</Alert> : <span className="field-help">They need a TaskFlow account first.</span>}
          </form>
        )}
      </div>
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
    <section aria-labelledby="activity-title">
      <div className="section-header">
        <h2 id="activity-title" className="title3">
          Activity
        </h2>
      </div>
      <div className="panel">
        {activity.isLoading ? (
          <div className="panel-pad stack">
            <Skeleton height={24} count={4} />
          </div>
        ) : activity.isError ? (
          <p className="panel-pad secondary">Activity didn't load.</p>
        ) : activity.data!.data.length === 0 ? (
          <p className="panel-pad secondary">No activity yet.</p>
        ) : (
          <ol className="timeline">
            {activity.data!.data.map((a) => (
              <li key={a.id}>
                <Avatar name={a.actor?.full_name ?? "?"} size="sm" />
                <div>
                  <span style={{ fontWeight: 500 }}>{a.actor?.full_name ?? "Someone"}</span>{" "}
                  <span className="secondary">{describe(a)}</span>
                  <time dateTime={a.created_at}>{timeAgo(a.created_at)}</time>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
