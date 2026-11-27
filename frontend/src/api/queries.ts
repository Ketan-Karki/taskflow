import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { dashboardApi, projectsApi, tasksApi } from "./endpoints";
import type { Page, Project, ProjectStatus, Task, TaskInput, TaskQuery } from "./types";

export const keys = {
  dashboard: ["dashboard"] as const,
  projects: (q: object) => ["projects", q] as const,
  project: (id: number) => ["project", id] as const,
  members: (id: number) => ["project", id, "members"] as const,
  activity: (id: number) => ["project", id, "activity"] as const,
  tasks: (q: TaskQuery) => ["tasks", q] as const,
  task: (id: number) => ["task", id] as const,
};

/* ---- Queries ----------------------------------------------------------------- */

/**
 * Starts loading a project or task as soon as the pointer rests on (or focus
 * reaches) a link to it, so the detail page usually opens with its data
 * already cached and the route transition shows real content, not a spinner.
 * One delegated listener covers every link in the app.
 */
export function useIntentPrefetch() {
  const qc = useQueryClient();
  useEffect(() => {
    const onIntent = (event: Event) => {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      const href = link?.getAttribute("href") ?? "";
      const project = /^\/projects\/(\d+)$/.exec(href);
      const task = /^\/tasks\/(\d+)$/.exec(href);
      if (project) {
        const id = Number(project[1]);
        void qc.prefetchQuery({ queryKey: keys.project(id), queryFn: () => projectsApi.get(id) });
      } else if (task) {
        const id = Number(task[1]);
        void qc.prefetchQuery({ queryKey: keys.task(id), queryFn: () => tasksApi.get(id) });
      }
    };
    document.addEventListener("pointerover", onIntent, { passive: true });
    document.addEventListener("focusin", onIntent);
    return () => {
      document.removeEventListener("pointerover", onIntent);
      document.removeEventListener("focusin", onIntent);
    };
  }, [qc]);
}

export const useDashboard = () => useQuery({ queryKey: keys.dashboard, queryFn: dashboardApi.stats });

export const useProjects = (q: { page?: number; size?: number; search?: string; status?: ProjectStatus }) =>
  useQuery({ queryKey: keys.projects(q), queryFn: () => projectsApi.list(q), placeholderData: keepPreviousData });

export const useProject = (id: number) =>
  useQuery({ queryKey: keys.project(id), queryFn: () => projectsApi.get(id) });

export const useMembers = (id: number) =>
  useQuery({ queryKey: keys.members(id), queryFn: () => projectsApi.members(id) });

export const useActivity = (id: number) =>
  useQuery({ queryKey: keys.activity(id), queryFn: () => projectsApi.activity(id, 1, 15) });

export const useTasks = (q: TaskQuery, enabled = true) =>
  useQuery({
    queryKey: keys.tasks(q),
    queryFn: () => tasksApi.list(q),
    placeholderData: keepPreviousData,
    enabled,
  });

export const useTask = (id: number) => useQuery({ queryKey: keys.task(id), queryFn: () => tasksApi.get(id) });

/* ---- Mutations --------------------------------------------------------------- */

/** After any task change, project counts, dashboard and timelines may all be stale. */
function useInvalidateTaskData() {
  const qc = useQueryClient();
  return (projectId?: number) => {
    qc.invalidateQueries({ queryKey: ["tasks"] });
    qc.invalidateQueries({ queryKey: keys.dashboard });
    qc.invalidateQueries({ queryKey: ["projects"] });
    if (projectId) qc.invalidateQueries({ queryKey: keys.project(projectId) });
  };
}

export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: projectsApi.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: keys.dashboard });
    },
  });
}

export function useUpdateProject(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Parameters<typeof projectsApi.update>[1]) => projectsApi.update(id, body),
    onSuccess: (project) => {
      qc.setQueryData(keys.project(id), project);
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: keys.dashboard });
      qc.invalidateQueries({ queryKey: keys.activity(id) });
    },
  });
}

export function useDeleteProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: projectsApi.remove,
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: keys.project(id) });
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: keys.dashboard });
    },
  });
}

export function useAddMember(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (email: string) => projectsApi.addMember(id, email),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project", id] });
    },
  });
}

export function useRemoveMember(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: number) => projectsApi.removeMember(id, userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project", id] });
      qc.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}

export function useCreateTask(projectId: number) {
  const invalidate = useInvalidateTaskData();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: TaskInput) => tasksApi.create(projectId, body),
    onSuccess: () => {
      invalidate(projectId);
      qc.invalidateQueries({ queryKey: keys.activity(projectId) });
    },
  });
}

export function useUpdateTask() {
  const invalidate = useInvalidateTaskData();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<TaskInput> }) => tasksApi.update(id, body),
    // Optimistic update so drag-and-drop feels instant; rolled back if the API refuses.
    onMutate: async ({ id, body }) => {
      await qc.cancelQueries({ queryKey: ["tasks"] });
      const snapshots = qc.getQueriesData<Page<Task>>({ queryKey: ["tasks"] });
      if (body.status) {
        for (const [key, page] of snapshots) {
          if (!page) continue;
          qc.setQueryData<Page<Task>>(key, {
            ...page,
            data: page.data.map((t) => (t.id === id ? { ...t, status: body.status! } : t)),
          });
        }
      }
      return { snapshots };
    },
    onError: (_err, _vars, ctx) => {
      ctx?.snapshots.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSuccess: (task) => {
      qc.setQueryData(keys.task(task.id), task);
      qc.invalidateQueries({ queryKey: keys.activity(task.project_id) });
    },
    onSettled: (task) => invalidate(task?.project_id),
  });
}

export function useDeleteTask() {
  const invalidate = useInvalidateTaskData();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (task: Task) => tasksApi.remove(task.id),
    onSuccess: (_, task) => {
      qc.removeQueries({ queryKey: keys.task(task.id) });
      qc.invalidateQueries({ queryKey: keys.activity(task.project_id) });
      invalidate(task.project_id);
    },
  });
}

export type { Project };
