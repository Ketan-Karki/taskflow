import { CalendarDays, CircleAlert, RotateCw, type LucideIcon } from "lucide-react";
import { animate, useReducedMotion } from "motion/react";
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";

import { ApiError } from "@/api/client";
import { PRIORITY_LABELS, STATUS_LABELS, type TaskPriority, type TaskStatus } from "@/api/types";

/* ---- Button ------------------------------------------------------------------ */

type Variant = "primary" | "secondary" | "plain" | "destructive";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "md" | "sm" | "lg";
  block?: boolean;
  loading?: boolean;
  icon?: LucideIcon;
}

export function Button({
  variant = "secondary",
  size = "md",
  block,
  loading,
  icon: Icon,
  children,
  disabled,
  className = "",
  ...rest
}: ButtonProps) {
  const sizeClass = size === "md" ? "" : `btn-${size}`;
  return (
    <button
      className={`btn btn-${variant} ${sizeClass} ${block ? "btn-block" : ""} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="spinner spinner-sm" aria-hidden /> : Icon && <Icon size={15} strokeWidth={2} />}
      {children}
    </button>
  );
}

/* ---- Form fields ------------------------------------------------------------- */

interface FieldProps {
  label: string;
  error?: string;
  help?: string;
  /** Align the label with the top of a multi-line control in grouped forms. */
  top?: boolean;
  /** Receives the control id, its description id, and the label id (for custom controls). */
  children: (id: string, describedBy: string | undefined, labelId: string) => ReactNode;
}

export function Field({ label, error, help, top, children }: FieldProps) {
  const id = useId();
  const describedBy = error ? `${id}-error` : help ? `${id}-help` : undefined;
  return (
    <div className={`field ${top ? "top" : ""}`}>
      <label className="field-label" htmlFor={id} id={`${id}-label`}>
        {label}
      </label>
      {children(id, describedBy, `${id}-label`)}
      {error ? (
        <span className="field-error" id={`${id}-error`}>
          <CircleAlert size={11} /> {error}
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

/* ---- Status, priority, people ------------------------------------------------ */

export function StatusDot({ status }: { status: TaskStatus }) {
  return <span className={`status-dot status-dot-${status}`} aria-hidden />;
}

export function StatusLabel({ status }: { status: TaskStatus }) {
  return (
    <span className="status">
      <StatusDot status={status} />
      {STATUS_LABELS[status]}
    </span>
  );
}

/** Priority as a 3-step level meter: one bar for low, three for high. */
export function PriorityMeter({ priority }: { priority: TaskPriority }) {
  return (
    <span className={`meter ${priority}`} aria-hidden>
      <i />
      <i />
      <i />
    </span>
  );
}

export function Priority({ priority, withLabel = false }: { priority: TaskPriority; withLabel?: boolean }) {
  return (
    <span
      className="row"
      style={{ gap: 6 }}
      role="img"
      aria-label={`${PRIORITY_LABELS[priority]} priority`}
      title={`${PRIORITY_LABELS[priority]} priority`}
    >
      <PriorityMeter priority={priority} />
      {withLabel && <span aria-hidden>{PRIORITY_LABELS[priority]}</span>}
    </span>
  );
}

// Earth tones for monograms; a person keeps the same tint everywhere.
const AVATAR_TONES = ["#4f5a35", "#7a5a2e", "#5d6872", "#6b4a3a", "#3f5a4a", "#6a6a4a"];

function toneFor(name: string): string {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function Avatar({ name, size = "md" }: { name: string; size?: "md" | "sm" | "lg" }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return (
    <span
      className={`avatar ${size === "md" ? "" : `avatar-${size}`}`}
      style={{ background: toneFor(name) }}
      title={name}
      aria-hidden
    >
      {initials}
    </span>
  );
}

export function DueDate({ date, overdue, icon = true }: { date: string | null; overdue?: boolean; icon?: boolean }) {
  if (!date) return <span className="due tertiary">No date</span>;
  return (
    <span className={`due ${overdue ? "overdue" : ""}`} title={overdue ? `Overdue, due ${formatDate(date)}` : formatDate(date)}>
      {icon && <CalendarDays size={12} aria-hidden />}
      {relativeDay(date)}
    </span>
  );
}

export function ProgressRing({ value, size = 22, stroke = 3 }: { value: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value));
  return (
    <svg
      className={`progress-ring ${pct >= 1 ? "done" : ""}`}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`${Math.round(pct * 100)}% complete`}
    >
      <circle className="progress-ring-track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
      <circle
        className="progress-ring-value"
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - pct)}
      />
    </svg>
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
      <Icon size={34} className="state-icon" strokeWidth={1.5} />
      <h3 className="title3">{title}</h3>
      {children && <p>{children}</p>}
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
      <CircleAlert size={34} className="state-icon" strokeWidth={1.5} />
      <h3 className="title3">This didn't load</h3>
      <p>{errorMessage(error)}</p>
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
    <div className="alert" role="alert">
      <CircleAlert size={14} style={{ flex: "none", marginTop: 1 }} />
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
      <span className="footnote secondary numeric">
        Page {page} of {pages}, {total} in total
      </span>
      <div className="row">
        <Button size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Previous
        </Button>
        <Button size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Next
        </Button>
      </div>
    </nav>
  );
}

/* ---- Formatting -------------------------------------------------------------- */

function parseDay(value: string): Date {
  return value.length === 10 ? new Date(`${value}T00:00:00`) : new Date(value);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "None";
  return parseDay(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/** "Today", "Tomorrow", "Yesterday", a weekday within the next week, otherwise "12 Dec". */
export function relativeDay(value: string): string {
  const date = parseDay(value);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((date.getTime() - today.getTime()) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  if (days > 1 && days < 7) return date.toLocaleDateString(undefined, { weekday: "long" });
  const sameYear = date.getFullYear() === today.getFullYear();
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

export function timeAgo(value: string): string {
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return "Just now";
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
  return "Just now";
}

/**
 * A number that counts up to its value when it appears, and eases between
 * values when it changes. Reduced-motion users get the value straight away;
 * the surrounding element carries the accessible label.
 */
export function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (reduceMotion) {
      node.textContent = String(value);
      return;
    }
    const from = Number(node.textContent) || 0;
    const controls = animate(from, value, {
      duration: Math.min(0.9, 0.35 + value * 0.02),
      ease: [0.2, 0.8, 0.2, 1],
      onUpdate: (v) => (node.textContent = String(Math.round(v))),
    });
    return () => controls.stop();
  }, [value, reduceMotion]);

  return (
    <span ref={ref} aria-hidden>
      {reduceMotion ? value : 0}
    </span>
  );
}
