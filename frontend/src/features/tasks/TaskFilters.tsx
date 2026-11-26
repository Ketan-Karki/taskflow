import { Search } from "lucide-react";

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
import { Input, Select } from "@/components/ui";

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
      <label className="search">
        <Search size={16} />
        <Input
          type="search"
          placeholder="Search tasks"
          aria-label="Search tasks"
          value={value.search}
          onChange={(e) => set({ search: e.target.value })}
        />
      </label>
      {showStatus && (
        <Select aria-label="Filter by status" value={value.status} onChange={(e) => set({ status: e.target.value as TaskStatus | "" })}>
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </Select>
      )}
      <Select aria-label="Filter by priority" value={value.priority} onChange={(e) => set({ priority: e.target.value as TaskPriority | "" })}>
        <option value="">Any priority</option>
        {PRIORITIES.map((p) => (
          <option key={p} value={p}>
            {PRIORITY_LABELS[p]}
          </option>
        ))}
      </Select>
      {members && (
        <Select aria-label="Filter by assignee" value={value.assignee} onChange={(e) => set({ assignee: e.target.value })}>
          <option value="">Anyone</option>
          <option value="me">Assigned to me</option>
          <option value="none">Unassigned</option>
          {members.map((m) => (
            <option key={m.user.id} value={m.user.id}>
              {m.user.full_name}
            </option>
          ))}
        </Select>
      )}
      {showSort && (
        <Select aria-label="Sort" value={value.sort} onChange={(e) => set({ sort: e.target.value })}>
          <option value="-created_at">Newest</option>
          <option value="created_at">Oldest</option>
          <option value="due_date">Due soonest</option>
          <option value="-priority">Priority: high first</option>
          <option value="priority">Priority: low first</option>
          <option value="-updated_at">Recently updated</option>
        </Select>
      )}
    </>
  );
}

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
