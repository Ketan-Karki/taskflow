import { Check, CheckCircle2, FolderClosed, Folders, LayoutGrid, LogOut, PanelLeft } from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Button as AriaButton, Dialog, DialogTrigger, Popover } from "react-aria-components";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";

import { useProjects } from "@/api/queries";
import { useAuth } from "@/auth/AuthContext";
import { ThemeSwitcher } from "@/theme/ThemeSwitcher";

import { Avatar, Spinner } from "./ui";

const SidebarContext = createContext<{ setOpen: (v: boolean) => void }>({ setOpen: () => undefined });

export function AppIcon({ size = "lg" }: { size?: "lg" | "sm" }) {
  return (
    <span className={`app-icon ${size === "sm" ? "app-icon-sm" : ""}`} aria-hidden>
      <Check size={size === "sm" ? 13 : 34} strokeWidth={3} />
    </span>
  );
}

/** Wraps every signed-in page: redirects to /login, renders sidebar + content. */
export function AppLayout() {
  const { user, bootstrapping } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  // Close the drawer (small windows) whenever the route changes.
  useEffect(() => setOpen(false), [location.pathname]);

  if (bootstrapping) return <Spinner label="Restoring session" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  return (
    <SidebarContext.Provider value={{ setOpen }}>
      <div className="app">
        <Sidebar open={open} />
        {open && <div className="sidebar-scrim" onClick={() => setOpen(false)} aria-hidden />}
        <div className="content">
          <Outlet />
        </div>
      </div>
    </SidebarContext.Provider>
  );
}

function Sidebar({ open }: { open: boolean }) {
  const projects = useProjects({ size: 50, status: "active" });

  return (
    <aside className={`sidebar ${open ? "open" : ""}`} aria-label="Sidebar">
      <Link to="/" className="sidebar-brand">
        <AppIcon size="sm" />
        TaskFlow
      </Link>
      <nav aria-label="Main">
        <NavLink to="/" end className="sidebar-item">
          <LayoutGrid size={16} />
          <span className="sidebar-item-label">Overview</span>
        </NavLink>
        <NavLink to="/my-tasks" className="sidebar-item">
          <CheckCircle2 size={16} />
          <span className="sidebar-item-label">Assigned to me</span>
        </NavLink>
        <NavLink to="/projects" end className="sidebar-item">
          <Folders size={16} />
          <span className="sidebar-item-label">All projects</span>
        </NavLink>
      </nav>

      <div className="sidebar-section" id="sidebar-projects">
        Projects
      </div>
      <nav aria-labelledby="sidebar-projects">
        {projects.data?.data.map((p) => {
          const open = p.task_counts.total - p.task_counts.completed;
          return (
            <NavLink key={p.id} to={`/projects/${p.id}`} className="sidebar-item">
              <FolderClosed size={16} />
              <span className="sidebar-item-label">{p.name}</span>
              {open > 0 && (
                <span className="count" aria-label={`${open} open tasks`}>
                  {open}
                </span>
              )}
            </NavLink>
          );
        })}
        {projects.data && projects.data.data.length === 0 && (
          <span className="sidebar-item tertiary">No projects yet</span>
        )}
      </nav>

      <div className="sidebar-spacer" />
      <AccountMenu />
    </aside>
  );
}

function AccountMenu() {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <DialogTrigger>
      <AriaButton className="sidebar-account" aria-label="Account and appearance">
        <Avatar name={user.full_name} />
        <span className="sidebar-account-text">
          <span className="headline">{user.full_name}</span>
          <span className="footnote secondary">{user.email}</span>
        </span>
      </AriaButton>
      <Popover className="ui-popover" placement="top start" offset={8} style={{ width: 240 }}>
        <Dialog className="stack" style={{ outline: "none", padding: 6, gap: 12 }} aria-label="Account">
          <div className="stack" style={{ gap: 6 }}>
            <span className="footnote secondary" style={{ fontWeight: 600 }}>
              Appearance
            </span>
            <ThemeSwitcher full />
          </div>
          <button className="btn btn-secondary btn-block" onClick={() => void logout()}>
            <LogOut size={14} /> Sign out
          </button>
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

/** Glass toolbar for a page; its separator appears only once content scrolls beneath it. */
export function Toolbar({ title, leading, children }: { title?: ReactNode; leading?: ReactNode; children?: ReactNode }) {
  const { setOpen } = useContext(SidebarContext);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 2);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`toolbar ${scrolled ? "scrolled" : ""}`}>
      <button className="icon-btn menu-button" onClick={() => setOpen(true)} aria-label="Show sidebar">
        <PanelLeft size={17} />
      </button>
      {leading}
      {title && <span className="toolbar-title">{title}</span>}
      <span className="toolbar-spacer" />
      <div className="toolbar-actions">{children}</div>
    </header>
  );
}

/** Auth pages bounce signed-in users to where they were going. */
export function GuestLayout() {
  const { user, bootstrapping } = useAuth();
  const location = useLocation();
  if (bootstrapping) return <Spinner label="Restoring session" />;
  if (user) {
    const from = (location.state as { from?: string } | null)?.from ?? "/";
    return <Navigate to={from} replace />;
  }
  return <Outlet />;
}
