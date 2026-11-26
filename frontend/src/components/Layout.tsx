import { LogOut } from "lucide-react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { ThemeSwitcher } from "@/theme/ThemeSwitcher";

import { Avatar, Spinner } from "./ui";

export function Wordmark() {
  return (
    <Link to="/" className="wordmark" aria-label="TaskFlow home">
      Task<span>Flow</span>
    </Link>
  );
}

/** Wraps every signed-in page: redirects to /login, renders the top bar. */
export function AppLayout() {
  const { user, bootstrapping, logout } = useAuth();
  const location = useLocation();

  if (bootstrapping) return <Spinner label="Restoring session" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  return (
    <div className="shell">
      <header className="topbar">
        <Wordmark />
        <nav className="nav" aria-label="Main">
          <NavLink to="/" end>
            Dashboard
          </NavLink>
          <NavLink to="/projects">Projects</NavLink>
          <NavLink to="/my-tasks">My tasks</NavLink>
        </nav>
        <div className="topbar-right">
          <ThemeSwitcher />
          <span className="caption hide-sm">{user.full_name}</span>
          <Avatar name={user.full_name} />
          <button className="icon-btn" onClick={() => void logout()} aria-label="Log out" title="Log out">
            <LogOut size={16} />
          </button>
        </div>
      </header>
      <main className="main">
        <Outlet />
      </main>
    </div>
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
