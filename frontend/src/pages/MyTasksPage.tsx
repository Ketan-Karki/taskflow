import { ListChecks, Search } from "lucide-react";
import { useState } from "react";

import { useTasks } from "@/api/queries";
import { useAuth } from "@/auth/AuthContext";
import { EmptyState, ErrorState, Pagination, Skeleton } from "@/components/ui";
import { EMPTY_FILTERS, TaskFilters, toTaskQuery, type FilterState } from "@/features/tasks/TaskFilters";
import { TaskTable } from "@/features/tasks/TaskTable";
import { useDebounced } from "@/hooks/useDebounced";

export function MyTasksPage() {
  const { user } = useAuth();
  const [filters, setFilters] = useState<FilterState>({ ...EMPTY_FILTERS, sort: "due_date" });
  const [page, setPage] = useState(1);
  const search = useDebounced(filters.search.trim());
  const tasks = useTasks({ ...toTaskQuery(filters, user!.id, search), assignee_id: user!.id, page, size: 15 });
  const filtered = Boolean(search || filters.status || filters.priority);

  return (
    <>
      <header className="page-header">
        <div className="stack">
          <span className="eyebrow">My tasks</span>
          <h1 className="heading">Assigned to you</h1>
          <p className="lead">Across every project you're a member of.</p>
        </div>
      </header>
      <div className="toolbar">
        <TaskFilters
          value={filters}
          onChange={(f) => {
            setFilters(f);
            setPage(1);
          }}
        />
        {tasks.isFetching && !tasks.isLoading && <span className="spinner spinner-sm" aria-label="Updating" />}
      </div>
      {tasks.isLoading ? (
        <Skeleton height={48} count={6} />
      ) : tasks.isError ? (
        <ErrorState error={tasks.error} onRetry={() => tasks.refetch()} />
      ) : tasks.data!.data.length === 0 ? (
        filtered ? (
          <EmptyState icon={Search} title="No tasks match these filters" />
        ) : (
          <EmptyState icon={ListChecks} title="Nothing assigned to you">
            When someone assigns you a task, it shows up here.
          </EmptyState>
        )
      ) : (
        <>
          <TaskTable tasks={tasks.data!.data} showProject />
          <Pagination page={page} pages={tasks.data!.meta.pages} total={tasks.data!.meta.total} onChange={setPage} />
        </>
      )}
    </>
  );
}
