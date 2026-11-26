import { request } from "./client";
import type {
  Activity,
  DashboardStats,
  Member,
  Page,
  Project,
  ProjectStatus,
  Task,
  TaskInput,
  TaskQuery,
  TokenResponse,
  User,
} from "./types";

type Envelope<T> = { data: T };
const unwrap = <T>(p: Promise<Envelope<T>>) => p.then((r) => r.data);

export const authApi = {
  login: (email: string, password: string) =>
    unwrap(
      request<Envelope<TokenResponse>>("/auth/login", {
        method: "POST",
        body: { email, password },
        auth: false,
      }),
    ),
  register: (full_name: string, email: string, password: string) =>
    unwrap(
      request<Envelope<TokenResponse>>("/auth/register", {
        method: "POST",
        body: { full_name, email, password },
        auth: false,
      }),
    ),
  logout: () => request<void>("/auth/logout", { method: "POST", auth: false }),
  me: () => unwrap(request<Envelope<User>>("/auth/me")),
};

export const projectsApi = {
  list: (query: { page?: number; size?: number; search?: string; status?: ProjectStatus }) =>
    request<Page<Project>>("/projects", { query }),
  get: (id: number) => unwrap(request<Envelope<Project>>(`/projects/${id}`)),
  create: (body: { name: string; description: string | null }) =>
    unwrap(request<Envelope<Project>>("/projects", { method: "POST", body })),
  update: (id: number, body: Partial<{ name: string; description: string | null; status: ProjectStatus }>) =>
    unwrap(request<Envelope<Project>>(`/projects/${id}`, { method: "PATCH", body })),
  remove: (id: number) => request<void>(`/projects/${id}`, { method: "DELETE" }),
  members: (id: number) => unwrap(request<Envelope<Member[]>>(`/projects/${id}/members`)),
  addMember: (id: number, email: string) =>
    unwrap(request<Envelope<Member>>(`/projects/${id}/members`, { method: "POST", body: { email } })),
  removeMember: (id: number, userId: number) =>
    request<void>(`/projects/${id}/members/${userId}`, { method: "DELETE" }),
  activity: (id: number, page = 1, size = 20) =>
    request<Page<Activity>>(`/projects/${id}/activity`, { query: { page, size } }),
};

export const tasksApi = {
  list: ({ project_id, ...query }: TaskQuery) =>
    request<Page<Task>>(project_id ? `/projects/${project_id}/tasks` : "/tasks", {
      query: { ...query },
    }),
  get: (id: number) => unwrap(request<Envelope<Task>>(`/tasks/${id}`)),
  create: (projectId: number, body: TaskInput) =>
    unwrap(request<Envelope<Task>>(`/projects/${projectId}/tasks`, { method: "POST", body })),
  update: (id: number, body: Partial<TaskInput>) =>
    unwrap(request<Envelope<Task>>(`/tasks/${id}`, { method: "PATCH", body })),
  remove: (id: number) => request<void>(`/tasks/${id}`, { method: "DELETE" }),
};

export const dashboardApi = {
  stats: () => unwrap(request<Envelope<DashboardStats>>("/dashboard/stats")),
};
