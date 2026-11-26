export type TaskStatus = "todo" | "in_progress" | "completed";
export type TaskPriority = "low" | "medium" | "high";
export type ProjectStatus = "active" | "archived";

export interface User {
  id: number;
  email: string;
  full_name: string;
  created_at?: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  user: User;
}

export interface PageMeta {
  page: number;
  size: number;
  total: number;
  pages: number;
}

export interface Page<T> {
  data: T[];
  meta: PageMeta;
}

export interface TaskCounts {
  total: number;
  todo: number;
  in_progress: number;
  completed: number;
}

export interface Project {
  id: number;
  name: string;
  description: string | null;
  status: ProjectStatus;
  owner: User;
  member_count: number;
  task_counts: TaskCounts;
  permissions: {
    can_update: boolean;
    can_delete: boolean;
    can_manage_members: boolean;
    can_create_tasks: boolean;
  };
  created_at: string;
  updated_at: string;
}

export interface Member {
  user: User;
  is_owner: boolean;
  joined_at: string;
}

export interface Task {
  id: number;
  project_id: number;
  project_name: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
  is_overdue: boolean;
  assignee: User | null;
  created_by: User;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  permissions: { can_update: boolean; can_delete: boolean; can_complete: boolean };
}

export interface TaskInput {
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
  assignee_id: number | null;
}

export interface Activity {
  id: number;
  project_id: number;
  task_id: number | null;
  actor: User | null;
  verb: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface DashboardStats {
  total_projects: number;
  active_projects: number;
  total_tasks: number;
  completed_tasks: number;
  pending_tasks: number;
  todo_tasks: number;
  in_progress_tasks: number;
  overdue_tasks: number;
  my_open_tasks: number;
}

export interface TaskQuery {
  project_id?: number;
  status?: TaskStatus[];
  priority?: TaskPriority[];
  assignee_id?: number;
  unassigned?: boolean;
  search?: string;
  overdue?: boolean;
  sort?: string;
  page?: number;
  size?: number;
}

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "Todo",
  in_progress: "In progress",
  completed: "Completed",
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export const STATUSES: TaskStatus[] = ["todo", "in_progress", "completed"];
export const PRIORITIES: TaskPriority[] = ["high", "medium", "low"];
