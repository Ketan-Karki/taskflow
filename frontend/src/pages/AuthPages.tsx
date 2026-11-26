import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";

import { ApiError } from "@/api/client";
import { useAuth } from "@/auth/AuthContext";
import { AppIcon } from "@/components/Layout";
import { Alert, Button, Field, Input, errorMessage } from "@/components/ui";
import { ThemeSwitcher } from "@/theme/ThemeSwitcher";

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="auth">
      <ThemeSwitcher className="auth-theme" />
      <div className="auth-card">
        <div className="auth-head">
          <AppIcon />
          <h1 className="title1">{title}</h1>
          <p>{subtitle}</p>
        </div>
        {children}
      </div>
    </main>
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
    <AuthShell title="Sign in to TaskFlow" subtitle="Projects, tasks and the people working on them.">
      <form className="form-grid" onSubmit={onSubmit} noValidate>
        {formError && <Alert>{formError}</Alert>}
        <Field label="Email" error={formState.errors.email?.message}>
          {(id, d) => (
            <Input className="input-lg" id={id} aria-describedby={d} type="email" autoComplete="email" placeholder="you@company.com"
              invalid={!!formState.errors.email} {...register("email")} />
          )}
        </Field>
        <Field label="Password" error={formState.errors.password?.message}>
          {(id, d) => (
            <Input className="input-lg" id={id} aria-describedby={d} type="password" autoComplete="current-password"
              invalid={!!formState.errors.password} {...register("password")} />
          )}
        </Field>
        <Button type="submit" variant="primary" size="lg" block loading={formState.isSubmitting}>
          Sign in
        </Button>
        <div className="auth-foot">
          <span>
            New to TaskFlow? <Link to="/register">Create an account</Link>
          </span>
          <span className="tertiary">Demo accounts: alice@demo.com, bob@demo.com, carol@demo.com, password Password123</span>
        </div>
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
    <AuthShell title="Create your account" subtitle="Then make a project and add your team.">
      <form className="form-grid" onSubmit={onSubmit} noValidate>
        {formError && <Alert>{formError}</Alert>}
        <Field label="Full name" error={e.full_name?.message}>
          {(id, d) => <Input className="input-lg" id={id} aria-describedby={d} autoComplete="name" invalid={!!e.full_name} {...register("full_name")} />}
        </Field>
        <Field label="Email" error={e.email?.message}>
          {(id, d) => (
            <Input className="input-lg" id={id} aria-describedby={d} type="email" autoComplete="email" invalid={!!e.email} {...register("email")} />
          )}
        </Field>
        <Field label="Password" error={e.password?.message} help="8+ characters with a letter and a number">
          {(id, d) => (
            <Input className="input-lg" id={id} aria-describedby={d} type="password" autoComplete="new-password" invalid={!!e.password}
              {...register("password")} />
          )}
        </Field>
        <Field label="Confirm password" error={e.confirm?.message}>
          {(id, d) => (
            <Input className="input-lg" id={id} aria-describedby={d} type="password" autoComplete="new-password" invalid={!!e.confirm}
              {...register("confirm")} />
          )}
        </Field>
        <Button type="submit" variant="primary" size="lg" block loading={formState.isSubmitting}>
          Create account
        </Button>
        <div className="auth-foot">
          <span>
            Already have an account? <Link to="/login">Sign in</Link>
          </span>
        </div>
      </form>
    </AuthShell>
  );
}
