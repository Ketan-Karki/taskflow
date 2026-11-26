import {
  PRIORITIES,
  PRIORITY_LABELS,
  STATUSES,
  STATUS_LABELS,
  type Member,
  type TaskPriority,
  type TaskQuery,
  type TaskStatus,
} from "@/api/types";
import { SearchInput } from "@/components/SearchInput";
import { Select } from "@/components/Select";
import { Avatar, PRIORITY_MARKS } from "@/components/ui";

export interface FilterState {
  search: string;
  status: TaskStatus | "";
  priority: TaskPriority | "";
  assignee: string; // "", "me", "none" or a user id
  sort: string;
}

export const EMPTY_FILTERS: FilterState = { search: "", status: "", priority: "", assignee: "", sort: "-created_at" };

interface Props {
  value: FilterState;
  onChange: (next: FilterState) => void;
  members?: Member[];
  showStatus?: boolean;
  showSort?: boolean;
}

export function TaskFilters({ value, onChange, members, showStatus = true, showSort = true }: Props) {
  const set = (patch: Partial<FilterState>) => onChange({ ...value, ...patch });
  return (
    <>
      <SearchInput placeholder="Search tasks" value={value.search} onChange={(search) => set({ search })} />
      {showStatus && (
        <Select
          size="sm"
          aria-label="Filter by status"
          value={value.status}
          onChange={(v) => set({ status: v as TaskStatus | "" })}
          options={[
            { value: "", label: "Any status" },
            ...STATUSES.map((s) => ({
              value: s,
              label: STATUS_LABELS[s],
              icon: <span className={`status-dot status-dot-${s}`} aria-hidden />,
            })),
          ]}
        />
      )}
      <Select
        size="sm"
        aria-label="Filter by priority"
        value={value.priority}
        onChange={(v) => set({ priority: v as TaskPriority | "" })}
        options={[
          { value: "", label: "Any priority" },
          ...PRIORITIES.map((p) => ({
            value: p,
            label: PRIORITY_LABELS[p],
            icon: (
              <span className={`priority priority-${p}`} style={{ width: 18 }} aria-hidden>
                {PRIORITY_MARKS[p]}
              </span>
            ),
          })),
        ]}
      />
      {members && (
        <Select
          size="sm"
          aria-label="Filter by assignee"
          value={value.assignee}
          onChange={(assignee) => set({ assignee })}
          options={[
            { value: "", label: "Anyone" },
            { value: "me", label: "Assigned to me" },
            { value: "none", label: "Unassigned" },
            ...members.map((m) => ({
              value: String(m.user.id),
              label: m.user.full_name,
              icon: <Avatar name={m.user.full_name} size="sm" />,
            })),
          ]}
        />
      )}
      {showSort && (
        <Select
          size="sm"
          aria-label="Sort"
          value={value.sort}
          onChange={(sort) => set({ sort })}
          options={SORT_OPTIONS}
        />
      )}
    </>
  );
}

const SORT_OPTIONS = [
  { value: "-created_at", label: "Newest" },
  { value: "created_at", label: "Oldest" },
  { value: "due_date", label: "Due soonest" },
  { value: "-priority", label: "Priority: high first" },
  { value: "priority", label: "Priority: low first" },
  { value: "-updated_at", label: "Recently updated" },
];

/** Turn UI filter state into API query params. */
export function toTaskQuery(f: FilterState, currentUserId: number, search: string): TaskQuery {
  return {
    search: search || undefined,
    status: f.status ? [f.status] : undefined,
    priority: f.priority ? [f.priority] : undefined,
    assignee_id: f.assignee === "me" ? currentUserId : f.assignee && f.assignee !== "none" ? Number(f.assignee) : undefined,
    unassigned: f.assignee === "none" || undefined,
    sort: f.sort,
  };
}
