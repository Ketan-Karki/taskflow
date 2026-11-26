import { CheckCircle2, Search } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";

import { useTasks } from "@/api/queries";
import type { TaskQuery } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import { Toolbar } from "@/components/Layout";
import { EmptyState, ErrorState, Pagination, Skeleton } from "@/components/ui";
import { EMPTY_FILTERS, TaskFilters, toTaskQuery, type FilterState } from "@/features/tasks/TaskFilters";
import { TaskTable } from "@/features/tasks/TaskTable";
import { useDebounced } from "@/hooks/useDebounced";

interface ListPreset {
  title: string;
  description: string;
  empty: string;
  query: TaskQuery;
  fixesStatus: boolean;
}

/** One list page; the Overview tiles open it with a preset (e.g. ?scope=all&overdue=1). */
function presetFrom(params: URLSearchParams, userId: number): ListPreset {
  const all = params.get("scope") === "all";
  const base: TaskQuery = all ? {} : { assignee_id: userId };
  if (params.get("overdue")) {
    return {
      title: "Overdue",
      description: "Open tasks past their due date, across your projects.",
      empty: "Nothing is overdue.",
      query: { ...base, overdue: true },
      fixesStatus: true,
    };
  }
  if (params.get("status") === "pending") {
    return {
      title: "Pending",
      description: "Tasks in Todo or In progress, across your projects.",
      empty: "No pending tasks.",
      query: { ...base, status: ["todo", "in_progress"] },
      fixesStatus: true,
    };
  }
  if (params.get("status") === "completed") {
    return {
      title: "Completed",
      description: "Finished tasks across your projects.",
      empty: "No completed tasks yet.",
      query: { ...base, status: ["completed"] },
      fixesStatus: true,
    };
  }
  if (all) {
    return {
      title: "All tasks",
      description: "Every task in projects you're a member of.",
      empty: "No tasks yet.",
      query: base,
      fixesStatus: false,
    };
  }
  return {
    title: "Assigned to me",
    description: "Across every project you're a member of.",
    empty: "When someone assigns you a task, it appears here.",
    query: base,
    fixesStatus: false,
  };
}

export function MyTasksPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const preset = presetFrom(params, user!.id);
  const [filters, setFilters] = useState<FilterState>({ ...EMPTY_FILTERS, sort: "due_date" });
  const [page, setPage] = useState(1);
  const search = useDebounced(filters.search.trim());

  const own = toTaskQuery(filters, user!.id, search);
  const tasks = useTasks({
    ...own,
    ...preset.query,
    // A preset that fixes status wins; otherwise the user's status filter applies.
    status: preset.fixesStatus ? preset.query.status : own.status,
    page,
    size: 20,
  });
  const filtered = Boolean(search || filters.priority || (!preset.fixesStatus && filters.status));

  return (
    <>
      <Toolbar title={preset.title} />
      <main className="page">
        <div className="page-head">
          <div className="page-head-text">
            <h1 className="large-title">{preset.title}</h1>
            <p>{preset.description}</p>
          </div>
        </div>
        <div className="filters">
          <TaskFilters
            value={filters}
            showStatus={!preset.fixesStatus}
            onChange={(f) => {
              setFilters(f);
              setPage(1);
            }}
          />
          {tasks.isFetching && !tasks.isLoading && <span className="spinner spinner-sm" aria-label="Updating" />}
        </div>
        {tasks.isLoading ? (
          <div className="stack">
            <Skeleton height={36} count={6} />
          </div>
        ) : tasks.isError ? (
          <ErrorState error={tasks.error} onRetry={() => tasks.refetch()} />
        ) : tasks.data!.data.length === 0 ? (
          filtered ? (
            <EmptyState icon={Search} title="No matching tasks">
              Try a different search or filter.
            </EmptyState>
          ) : (
            <EmptyState icon={CheckCircle2} title={preset.empty} />
          )
        ) : (
          <>
            <TaskTable tasks={tasks.data!.data} showProject />
            <Pagination page={page} pages={tasks.data!.meta.pages} total={tasks.data!.meta.total} onChange={setPage} />
          </>
        )}
      </main>
    </>
  );
}
