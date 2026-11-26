import { Compass } from "lucide-react";
import { Link, Route, Routes } from "react-router-dom";

import { AppLayout, GuestLayout, Toolbar } from "@/components/Layout";
import { EmptyState } from "@/components/ui";
import { LoginPage, RegisterPage } from "@/pages/AuthPages";
import { DashboardPage } from "@/pages/DashboardPage";
import { MyTasksPage } from "@/pages/MyTasksPage";
import { ProjectDetailPage } from "@/pages/ProjectDetailPage";
import { ProjectsPage } from "@/pages/ProjectsPage";
import { TaskDetailPage } from "@/pages/TaskDetailPage";

function NotFound() {
  return (
    <>
      <Toolbar />
      <main className="page">
        <EmptyState icon={Compass} title="Page not found" action={<Link to="/">Go to Overview</Link>}>
          That address doesn't match anything here.
        </EmptyState>
      </main>
    </>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<GuestLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>
      <Route element={<AppLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
        <Route path="/tasks/:taskId" element={<TaskDetailPage />} />
        <Route path="/my-tasks" element={<MyTasksPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
