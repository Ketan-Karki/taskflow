import { CircleAlert, RotateCw, type LucideIcon } from "lucide-react";
import {
  forwardRef,
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

import { ApiError } from "@/api/client";
import { PRIORITY_LABELS, STATUS_LABELS, type TaskPriority, type TaskStatus } from "@/api/types";

/* ---- Button ------------------------------------------------------------------ */

type Variant = "primary" | "secondary" | "ghost" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "md" | "sm";
  loading?: boolean;
  icon?: LucideIcon;
}

export function Button({
  variant = "secondary",
  size = "md",
  loading,
  icon: Icon,
  children,
  disabled,
  className = "",
  ...rest
}: ButtonProps) {
  return (
    <button
      className={`btn btn-${variant} ${size === "sm" ? "btn-sm" : ""} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="spinner spinner-sm" aria-hidden /> : Icon && <Icon size={16} />}
      {children}
    </button>
  );
}

/* ---- Form fields ------------------------------------------------------------- */

interface FieldProps {
  label: string;
  error?: string;
  help?: string;
  children: (id: string, describedBy: string | undefined) => ReactNode;
}

export function Field({ label, error, help, children }: FieldProps) {
  const id = useId();
  const describedBy = error ? `${id}-error` : help ? `${id}-help` : undefined;
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {children(id, describedBy)}
      {error ? (
        <span className="field-error" id={`${id}-error`}>
          <CircleAlert size={12} /> {error}
        </span>
      ) : (
        help && (
          <span className="field-help" id={`${id}-help`}>
            {help}
          </span>
        )
      )}
    </div>
  );
}

type WithError = { invalid?: boolean };

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & WithError>(
  ({ invalid, className = "", ...rest }, ref) => (
    <input ref={ref} className={`input ${className}`} aria-invalid={invalid || undefined} {...rest} />
  ),
);

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & WithError>(
  ({ invalid, className = "", ...rest }, ref) => (
    <textarea ref={ref} className={`textarea ${className}`} aria-invalid={invalid || undefined} {...rest} />
  ),
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & WithError>(
  ({ invalid, className = "", ...rest }, ref) => (
    <select ref={ref} className={`select ${className}`} aria-invalid={invalid || undefined} {...rest} />
  ),
);

/* ---- Badges & avatars -------------------------------------------------------- */

export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span className={`badge badge-${status}`}>
      <span className="badge-dot" aria-hidden />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return <span className={`badge badge-${priority}`}>{PRIORITY_LABELS[priority]}</span>;
}

export function Avatar({ name, size = "md" }: { name: string; size?: "md" | "sm" }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return (
    <span className={`avatar ${size === "sm" ? "avatar-sm" : ""}`} title={name} aria-hidden>
      {initials}
    </span>
  );
}

/* ---- States ------------------------------------------------------------------ */

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="page-loader" role="status" aria-label={label}>
      <span className="spinner" />
    </div>
  );
}

export function Skeleton({ height = 96, count = 1 }: { height?: number; count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton" style={{ height }} aria-hidden />
      ))}
    </>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="state">
      <Icon size={28} className="state-icon" strokeWidth={1.5} />
      <div className="title" style={{ color: "var(--ink)" }}>
        {title}
      </div>
      {children && <p style={{ margin: 0, maxWidth: 420 }}>{children}</p>}
      {action}
    </div>
  );
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong";
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="state" role="alert">
      <CircleAlert size={28} style={{ color: "var(--signal-danger)" }} strokeWidth={1.5} />
      <div className="title" style={{ color: "var(--ink)" }}>
        Couldn't load this
      </div>
      <p style={{ margin: 0 }}>{errorMessage(error)}</p>
      {onRetry && (
        <Button icon={RotateCw} onClick={onRetry} size="sm">
          Try again
        </Button>
      )}
    </div>
  );
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <div className="alert alert-danger" role="alert">
      <CircleAlert size={16} style={{ flex: "none" }} />
      <span>{children}</span>
    </div>
  );
}

/* ---- Pagination -------------------------------------------------------------- */

export function Pagination({
  page,
  pages,
  total,
  onChange,
}: {
  page: number;
  pages: number;
  total: number;
  onChange: (page: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="caption">
        Page {page} of {pages} · {total} total
      </span>
      <div className="row">
        <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Previous
        </Button>
        <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Next
        </Button>
      </div>
    </nav>
  );
}

/* ---- Formatting -------------------------------------------------------------- */

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = value.length === 10 ? new Date(`${value}T00:00:00`) : new Date(value);
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function timeAgo(value: string): string {
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const units: [number, string][] = [
    [60 * 60 * 24 * 365, "y"],
    [60 * 60 * 24 * 30, "mo"],
    [60 * 60 * 24, "d"],
    [60 * 60, "h"],
    [60, "m"],
  ];
  for (const [size, label] of units) {
    if (seconds >= size) return `${Math.floor(seconds / size)}${label} ago`;
  }
  return "just now";
}
