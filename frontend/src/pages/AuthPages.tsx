import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";

import { ApiError } from "@/api/client";
import { useAuth } from "@/auth/AuthContext";
import { Wordmark } from "@/components/Layout";
import { Alert, Button, Field, Input, errorMessage } from "@/components/ui";
import { ThemeSwitcher } from "@/theme/ThemeSwitcher";

const SPECTRUM = ["#5a0f2e", "#8c1d40", "#a0336b", "#7f3a8f", "#5e2a78"];

function AuthShell({ eyebrow, title, lead, children }: { eyebrow: string; title: string; lead: string; children: ReactNode }) {
  return (
    <div className="auth">
      <section className="auth-panel">
        <ThemeSwitcher className="auth-theme" />
        <div className="auth-form stack" style={{ gap: "var(--space-8)" }}>
          <Wordmark />
          <div className="stack" style={{ gap: "var(--space-2)" }}>
            <span className="eyebrow">{eyebrow}</span>
            <h1 className="display">{title}</h1>
            <p className="lead">{lead}</p>
          </div>
          {children}
        </div>
      </section>
      <aside className="auth-art" aria-hidden>
        <div className="auth-art-copy">
          <p className="lead" style={{ maxWidth: 420 }}>
            Projects, tasks and the people on them. <span style={{ color: "var(--ink)" }}>Who can do what</span> is
            decided by policy, not by role.
          </p>
        </div>
        {/* The stacked-panel cascade: steps up and to the right, front to back. */}
        <div className="cascade">
          {SPECTRUM.map((color, i) => (
            <div
              key={color}
              style={{ background: color, left: `${12 + i * 14}%`, bottom: `${6 + i * 8}%`, zIndex: 5 - i }}
            />
          ))}
        </div>
      </aside>
    </div>
  );
}

const loginSchema = z.object({
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

export function LoginPage() {
  const { login } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setFormError(null);
    try {
      await login(email, password);
    } catch (err) {
      setFormError(errorMessage(err));
    }
  });

  return (
    <AuthShell eyebrow="Welcome back" title="Sign in" lead="Pick up where your team left off.">
      <form className="form-grid" onSubmit={onSubmit} noValidate>
        {formError && <Alert>{formError}</Alert>}
        <Field label="Email" error={formState.errors.email?.message}>
          {(id, d) => (
            <Input id={id} aria-describedby={d} type="email" autoComplete="email" placeholder="you@company.com"
              invalid={!!formState.errors.email} {...register("email")} />
          )}
        </Field>
        <Field label="Password" error={formState.errors.password?.message}>
          {(id, d) => (
            <Input id={id} aria-describedby={d} type="password" autoComplete="current-password"
              invalid={!!formState.errors.password} {...register("password")} />
          )}
        </Field>
        <Button type="submit" variant="primary" loading={formState.isSubmitting}>
          Sign in
        </Button>
        <p className="caption" style={{ margin: 0 }}>
          New here? <Link to="/register">Create an account</Link>
        </p>
        <p className="caption subtle" style={{ margin: 0 }}>
          Demo: alice@demo.com / Password123 (also bob@ and carol@)
        </p>
      </form>
    </AuthShell>
  );
}

const registerSchema = z
  .object({
    full_name: z.string().trim().min(1, "Name is required").max(120),
    email: z.string().trim().min(1, "Email is required").email("Enter a valid email"),
    password: z
      .string()
      .min(8, "At least 8 characters")
      .regex(/[A-Za-z]/, "Include a letter")
      .regex(/\d/, "Include a number"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match" });

export function RegisterPage() {
  const { register: signUp } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState, setError } = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = handleSubmit(async ({ full_name, email, password }) => {
    setFormError(null);
    try {
      await signUp(full_name, email, password);
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_TAKEN") {
        setError("email", { message: err.message });
      } else if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        for (const [field, message] of Object.entries(err.fieldErrors)) {
          setError(field as "email", { message });
        }
      } else {
        setFormError(errorMessage(err));
      }
    }
  });

  const e = formState.errors;
  return (
    <AuthShell eyebrow="Get started" title="Create account" lead="Set up projects and invite your team.">
      <form className="form-grid" onSubmit={onSubmit} noValidate>
        {formError && <Alert>{formError}</Alert>}
        <Field label="Full name" error={e.full_name?.message}>
          {(id, d) => <Input id={id} aria-describedby={d} autoComplete="name" invalid={!!e.full_name} {...register("full_name")} />}
        </Field>
        <Field label="Email" error={e.email?.message}>
          {(id, d) => (
            <Input id={id} aria-describedby={d} type="email" autoComplete="email" invalid={!!e.email} {...register("email")} />
          )}
        </Field>
        <Field label="Password" error={e.password?.message} help="8+ characters with a letter and a number">
          {(id, d) => (
            <Input id={id} aria-describedby={d} type="password" autoComplete="new-password" invalid={!!e.password}
              {...register("password")} />
          )}
        </Field>
        <Field label="Confirm password" error={e.confirm?.message}>
          {(id, d) => (
            <Input id={id} aria-describedby={d} type="password" autoComplete="new-password" invalid={!!e.confirm}
              {...register("confirm")} />
          )}
        </Field>
        <Button type="submit" variant="primary" loading={formState.isSubmitting}>
          Create account
        </Button>
        <p className="caption" style={{ margin: 0 }}>
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </AuthShell>
  );
}
