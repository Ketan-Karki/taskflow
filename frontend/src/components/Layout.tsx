import { Check, CheckCircle2, FolderClosed, Folders, LayoutGrid, LogOut, PanelLeft, Pin, PinOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Button as AriaButton, Dialog, DialogTrigger, Popover } from "react-aria-components";
import { motion, useReducedMotion } from "motion/react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";

import { useIntentPrefetch, useProjects } from "@/api/queries";
import { useAuth } from "@/auth/AuthContext";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from "@/components/shadcn/sidebar";
import { ThemeSwitcher } from "@/theme/ThemeSwitcher";

import { PageTransition } from "./PageTransition";
import { Avatar, Spinner } from "./ui";

const PIN_KEY = "taskflow-sidebar-pinned";

function readPinned() {
  try {
    return localStorage.getItem(PIN_KEY) === "true";
  } catch {
    return false;
  }
}

/**
 * Brand mark with a holographic foil sheen that follows the pointer, like the
 * security foil on a field-equipment tag.
 */
export function AppIcon({ size = "lg" }: { size?: "lg" | "sm" }) {
  const onMove = (event: PointerEvent<HTMLSpanElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--mx", `${((event.clientX - rect.left) / rect.width) * 100}%`);
    event.currentTarget.style.setProperty("--my", `${((event.clientY - rect.top) / rect.height) * 100}%`);
  };
  return (
    <span className={`app-icon holo ${size === "sm" ? "app-icon-sm" : ""}`} onPointerMove={onMove} aria-hidden>
      <Check size={size === "sm" ? 13 : 34} strokeWidth={3} />
    </span>
  );
}

/** Wraps every signed-in page: redirects to /login, renders sidebar + content. */
export function AppLayout() {
  const { user, bootstrapping } = useAuth();
  const location = useLocation();
  const [pinned, setPinned] = useState(readPinned);
  const [peeking, setPeeking] = useState(false);

  const changePinned = useCallback((value: boolean) => {
    setPinned(value);
    setPeeking(false);
    try {
      localStorage.setItem(PIN_KEY, String(value));
    } catch {
      /* storage unavailable: the choice lasts for this visit only */
    }
  }, []);

  // Picking a destination from a peeking sidebar puts it away, alongside the
  // page transition, rather than leaving it over the new page.
  useEffect(() => setPeeking(false), [location.pathname]);

  if (bootstrapping) return <Spinner label="Restoring session" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  return (
    <SidebarProvider open={pinned || peeking} onOpenChange={changePinned}>
      <AppSidebar pinned={pinned} onPinnedChange={changePinned} onPeek={setPeeking} />
      <SidebarInset className="content">
        <CloseOnNavigate />
        <PageTransition>
          <Outlet />
        </PageTransition>
      </SidebarInset>
    </SidebarProvider>
  );
}

/** Per-route side effects that need the router and sidebar context. */
function CloseOnNavigate() {
  useIntentPrefetch();
  const { setOpenMobile } = useSidebar();
  const { pathname } = useLocation();
  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile]);
  return null;
}

/**
 * Unpinned, the sidebar rests as an icon rail and opens over the content while
 * the pointer or keyboard focus is inside it. Pinned, it stays open and takes
 * its own column.
 */
function AppSidebar({
  pinned,
  onPinnedChange,
  onPeek,
}: {
  pinned: boolean;
  onPinnedChange: (value: boolean) => void;
  onPeek: (value: boolean) => void;
}) {
  const projects = useProjects({ size: 50, status: "active" });
  const { isMobile } = useSidebar();
  const timer = useRef<number | undefined>(undefined);
  const [menuOpen, setMenuOpen] = useState(false);
  const holdOpen = useRef(false);
  holdOpen.current = menuOpen;

  const peek = (value: boolean, delay: number) => {
    window.clearTimeout(timer.current);
    if (pinned || isMobile) return;
    timer.current = window.setTimeout(() => {
      // Keep it open while the account popover (rendered outside) is showing.
      if (!value && holdOpen.current) return;
      onPeek(value);
    }, delay);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const pinLabel = pinned ? "Unpin sidebar" : "Pin sidebar open";

  return (
    <Sidebar
      collapsible="icon"
      overlay={!pinned}
      className="app-sidebar"
      onPointerEnter={() => peek(true, 90)}
      onPointerLeave={() => peek(false, 220)}
      onFocus={() => peek(true, 0)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) peek(false, 0);
      }}
    >
      <SidebarHeader className="app-sidebar-head">
        <Link to="/" className="sidebar-brand">
          <AppIcon size="sm" />
          <span className="sidebar-brand-name">TaskFlow</span>
        </Link>
        {!isMobile && (
          <button
            type="button"
            className="pin-button"
            aria-pressed={pinned}
            aria-label={pinLabel}
            title={`${pinLabel} (Ctrl+B)`}
            onClick={() => onPinnedChange(!pinned)}
          >
            {pinned ? <PinOff size={14} /> : <Pin size={14} />}
          </button>
        )}
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            <NavItem to="/" end icon={<LayoutGrid />} label="Overview" />
            <NavItem to="/my-tasks" icon={<CheckCircle2 />} label="Assigned to me" />
            <NavItem to="/projects" end icon={<Folders />} label="All projects" />
          </SidebarMenu>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Projects</SidebarGroupLabel>
          <SidebarMenu>
            {projects.data?.data.map((p) => {
              const open = p.task_counts.total - p.task_counts.completed;
              return (
                <NavItem
                  key={p.id}
                  to={`/projects/${p.id}`}
                  icon={<FolderClosed />}
                  label={p.name}
                  badge={open > 0 ? <span aria-label={`${open} open tasks`}>{open}</span> : undefined}
                />
              );
            })}
            {projects.data && projects.data.data.length === 0 && (
              <li className="sidebar-empty">No projects yet</li>
            )}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <AccountMenu open={menuOpen} onOpenChange={setMenuOpen} />
      </SidebarFooter>
    </Sidebar>
  );
}

function NavItem({
  to,
  end,
  icon,
  label,
  badge,
}: {
  to: string;
  end?: boolean;
  icon: ReactNode;
  label: string;
  badge?: ReactNode;
}) {
  const { pathname } = useLocation();
  const active = end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`);
  const reduceMotion = useReducedMotion();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={active} tooltip={label}>
        <NavLink to={to} end={end}>
          {active && (
            <motion.span
              layoutId="nav-marker"
              className="nav-marker"
              transition={reduceMotion ? { duration: 0 } : { type: "spring", bounce: 0.15, duration: 0.35 }}
              aria-hidden
            />
          )}
          {icon}
          <span>{label}</span>
        </NavLink>
      </SidebarMenuButton>
      {badge && <SidebarMenuBadge>{badge}</SidebarMenuBadge>}
    </SidebarMenuItem>
  );
}

function AccountMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <DialogTrigger isOpen={open} onOpenChange={onOpenChange}>
      <AriaButton className="sidebar-account" aria-label={`Account: ${user.full_name}`}>
        <Avatar name={user.full_name} />
        <span className="sidebar-account-text">
          <span className="headline">{user.full_name}</span>
          <span className="footnote">{user.email}</span>
        </span>
      </AriaButton>
      <Popover className="ui-popover" placement="top start" offset={8} style={{ width: 240 }}>
        <Dialog className="stack" style={{ outline: "none", padding: 6, gap: 10 }} aria-label="Account">
          <div className="stack" style={{ gap: 2, padding: "2px 4px" }}>
            <span className="headline">{user.full_name}</span>
            <span className="footnote secondary">{user.email}</span>
          </div>
          <button className="btn btn-secondary btn-block" onClick={() => void logout()}>
            <LogOut size={14} /> Sign out
          </button>
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

/**
 * Glass toolbar for a page; its separator appears only once content scrolls
 * beneath it. The appearance switch lives here so it is on every screen.
 */
export function Toolbar({ title, leading, children }: { title?: ReactNode; leading?: ReactNode; children?: ReactNode }) {
  const { toggleSidebar } = useSidebar();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 2);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`toolbar ${scrolled ? "scrolled" : ""}`}>
      <button className="icon-btn menu-button" onClick={toggleSidebar} aria-label="Show sidebar">
        <PanelLeft size={17} />
      </button>
      {leading}
      {title && <span className="toolbar-title">{title}</span>}
      <span className="toolbar-spacer" />
      <div className="toolbar-actions">
        {children}
        <ThemeSwitcher compact />
      </div>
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
  return (
    <PageTransition>
      <Outlet />
    </PageTransition>
  );
}
