import { FolderClosed, Plus, Search, Users } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useCreateProject, useProjects } from "@/api/queries";
import type { ProjectStatus } from "@/api/types";
import { useToast } from "@/components/Toast";
import { SearchInput } from "@/components/SearchInput";
import { Select } from "@/components/Select";
import { Toolbar } from "@/components/Layout";
import { Button, EmptyState, ErrorState, Pagination, ProgressRing, Skeleton } from "@/components/ui";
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
      <Toolbar title="All projects">
        <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
          New project
        </Button>
      </Toolbar>
      <main className="page">
        <div className="page-head">
          <div className="page-head-text">
            <h1 className="large-title">All projects</h1>
            <p>Projects you're a member of.</p>
          </div>
        </div>

        <div className="filters">
          <SearchInput
            placeholder="Search projects"
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
          />
          <Select
            size="sm"
            aria-label="Filter by status"
            value={status}
            onChange={(v) => {
              setStatus(v as ProjectStatus | "");
              setPage(1);
            }}
            options={[
              { value: "", label: "Active and archived" },
              { value: "active", label: "Active" },
              { value: "archived", label: "Archived" },
            ]}
          />
          {query.isFetching && !query.isLoading && <span className="spinner spinner-sm" aria-label="Updating" />}
        </div>

        {query.isLoading ? (
          <div className="stack">
            <Skeleton height={52} count={5} />
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : query.data!.data.length === 0 ? (
          filtered ? (
            <EmptyState icon={Search} title="No matching projects">
              Try a different search or status.
            </EmptyState>
          ) : (
            <EmptyState
              icon={FolderClosed}
              title="No projects yet"
              action={
                <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
                  New project
                </Button>
              }
            >
              A project holds tasks and the people working on them.
            </EmptyState>
          )
        ) : (
          <>
            <div className="panel list">
              {query.data!.data.map((p) => {
                const { total, completed } = p.task_counts;
                return (
                  <Link key={p.id} to={`/projects/${p.id}`} className="list-row has-leading" style={{ minHeight: 56 }}>
                    <ProgressRing value={total ? completed / total : 0} size={24} />
                    <span className="list-row-main">
                      <span className="row" style={{ gap: 6 }}>
                        <span className="headline truncate">{p.name}</span>
                        {p.status === "archived" && <span className="badge">Archived</span>}
                      </span>
                      <span className="footnote secondary truncate">{p.description || "No description"}</span>
                    </span>
                    <span className="footnote secondary hide-sm" style={{ width: 120 }}>
                      {total === 0 ? "No tasks" : `${completed} of ${total} done`}
                    </span>
                    <span className="footnote secondary hide-sm" style={{ width: 120 }}>
                      {p.permissions.can_update ? "You own this" : `Owned by ${p.owner.full_name.split(" ")[0]}`}
                    </span>
                    <span className="row footnote secondary" style={{ gap: 4, width: 40 }} aria-label={`${p.member_count} members`}>
                      <Users size={12} aria-hidden /> {p.member_count}
                    </span>
                  </Link>
                );
              })}
            </div>
            <Pagination page={page} pages={query.data!.meta.pages} total={query.data!.meta.total} onChange={setPage} />
          </>
        )}
      </main>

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
