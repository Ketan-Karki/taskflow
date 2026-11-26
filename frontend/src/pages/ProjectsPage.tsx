import { FolderKanban, Plus, Search, Users } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useCreateProject, useProjects } from "@/api/queries";
import type { ProjectStatus } from "@/api/types";
import { useToast } from "@/components/Toast";
import { Button, EmptyState, ErrorState, Input, Pagination, Select, Skeleton } from "@/components/ui";
import { ProjectFormModal } from "@/features/projects/ProjectForm";
import { useDebounced } from "@/hooks/useDebounced";

export function ProjectsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ProjectStatus | "">("");
  const [creating, setCreating] = useState(false);
  const debounced = useDebounced(search.trim());
  const query = useProjects({ page, size: 12, search: debounced || undefined, status: status || undefined });
  const create = useCreateProject();
  const toast = useToast();
  const navigate = useNavigate();

  const filtered = Boolean(debounced || status);

  return (
    <>
      <header className="page-header">
        <div className="stack">
          <span className="eyebrow">Projects</span>
          <h1 className="heading">Your projects</h1>
          <p className="lead">Only projects you're a member of appear here.</p>
        </div>
        <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
          New project
        </Button>
      </header>

      <div className="toolbar">
        <label className="search">
          <Search size={16} />
          <Input
            type="search"
            placeholder="Search projects"
            aria-label="Search projects"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <Select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as ProjectStatus | "");
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </Select>
        {query.isFetching && !query.isLoading && <span className="spinner spinner-sm" aria-label="Updating" />}
      </div>

      {query.isLoading ? (
        <div className="grid-cards">
          <Skeleton height={150} count={6} />
        </div>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : query.data!.data.length === 0 ? (
        filtered ? (
          <EmptyState icon={Search} title="No matching projects">
            Try a different search or clear the status filter.
          </EmptyState>
        ) : (
          <EmptyState
            icon={FolderKanban}
            title="No projects yet"
            action={
              <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
                Create project
              </Button>
            }
          >
            Projects hold your tasks and the people working on them.
          </EmptyState>
        )
      ) : (
        <>
          <div className="grid-cards">
            {query.data!.data.map((p) => {
              const pct = p.task_counts.total ? Math.round((p.task_counts.completed / p.task_counts.total) * 100) : 0;
              return (
                <Link key={p.id} to={`/projects/${p.id}`} className="card card-link stack" style={{ gap: "var(--space-3)" }}>
                  <div className="row">
                    <span className="title" style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {p.name}
                    </span>
                    {p.status === "archived" && <span className="badge">Archived</span>}
                    {p.permissions.can_update && <span className="badge badge-brand">Owner</span>}
                  </div>
                  <p className="caption" style={{ margin: 0, minHeight: 36, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                    {p.description || "No description"}
                  </p>
                  <div className="progress" aria-label={`${pct}% complete`}>
                    <div style={{ width: `${pct}%` }} />
                  </div>
                  <div className="task-meta">
                    <span>
                      {p.task_counts.completed}/{p.task_counts.total} tasks done
                    </span>
                    <span className="spacer" />
                    <Users size={12} /> {p.member_count}
                  </div>
                </Link>
              );
            })}
          </div>
          <Pagination page={page} pages={query.data!.meta.pages} total={query.data!.meta.total} onChange={setPage} />
        </>
      )}

      {creating && (
        <ProjectFormModal
          onClose={() => setCreating(false)}
          onSubmit={async ({ name, description }) => {
            const project = await create.mutateAsync({ name, description });
            toast.success("Project created");
            navigate(`/projects/${project.id}`);
          }}
        />
      )}
    </>
  );
}
