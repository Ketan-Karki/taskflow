import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { ApiError } from "@/api/client";
import { PRIORITIES, PRIORITY_LABELS, STATUSES, STATUS_LABELS, type Member, type Task, type TaskInput } from "@/api/types";
import { Modal } from "@/components/Modal";
import { DatePicker } from "@/components/DatePicker";
import { Select } from "@/components/Select";
import { Alert, Avatar, Button, Field, Input, PRIORITY_MARKS, Textarea, errorMessage } from "@/components/ui";

const schema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200, "Keep it under 200 characters"),
    description: z.string().max(10000),
    status: z.enum(["todo", "in_progress", "completed"]),
    priority: z.enum(["low", "medium", "high"]),
    due_date: z.string(),
    assignee_id: z.string(),
  })
  // Mirrors the task:complete policy so the user hears about it before submitting.
  // The API remains the authority.
  .superRefine((v, ctx) => {
    if (v.status !== "completed") return;
    if (!v.assignee_id) ctx.addIssue({ code: "custom", path: ["assignee_id"], message: "Completed tasks need an assignee" });
    if (!v.description.trim()) ctx.addIssue({ code: "custom", path: ["description"], message: "Required before completing" });
    if (!v.due_date) ctx.addIssue({ code: "custom", path: ["due_date"], message: "Required before completing" });
  });
type Values = z.infer<typeof schema>;

const FIELD_FROM_API: Record<string, keyof Values> = {
  title: "title",
  description: "description",
  due_date: "due_date",
  assignee_id: "assignee_id",
  status: "status",
  priority: "priority",
};

interface Props {
  task?: Task;
  members: Member[];
  onClose: () => void;
  onSubmit: (input: TaskInput) => Promise<unknown>;
}

export function TaskFormModal({ task, members, onClose, onSubmit }: Props) {
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState, setError, control } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: task?.title ?? "",
      description: task?.description ?? "",
      status: task?.status ?? "todo",
      priority: task?.priority ?? "medium",
      due_date: task?.due_date ?? "",
      assignee_id: task?.assignee ? String(task.assignee.id) : "",
    },
  });
  const e = formState.errors;

  const submit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      await onSubmit({
        title: v.title.trim(),
        description: v.description.trim() || null,
        status: v.status,
        priority: v.priority,
        due_date: v.due_date || null,
        assignee_id: v.assignee_id ? Number(v.assignee_id) : null,
      });
      onClose();
    } catch (err) {
      const fields = err instanceof ApiError ? err.fieldErrors : {};
      const mapped = Object.entries(fields).filter(([f]) => FIELD_FROM_API[f]);
      if (mapped.length) {
        mapped.forEach(([f, m]) => setError(FIELD_FROM_API[f], { message: m }));
      } else if (err instanceof ApiError && err.code === "ASSIGNEE_NOT_MEMBER") {
        setError("assignee_id", { message: err.message });
      } else {
        setFormError(errorMessage(err));
      }
    }
  });

  return (
    <Modal title={task ? "Edit task" : "New task"} onClose={onClose}>
      <form className="form-grid" onSubmit={submit} noValidate>
        {formError && <Alert>{formError}</Alert>}
        <div className="form-group">
        <Field label="Title" error={e.title?.message}>
          {(id, d) => <Input id={id} aria-describedby={d} invalid={!!e.title} placeholder="What needs doing?" autoFocus {...register("title")} />}
        </Field>
        <Field label="Description" error={e.description?.message} top>
          {(id, d) => <Textarea id={id} aria-describedby={d} invalid={!!e.description} rows={4} {...register("description")} />}
        </Field>
          <Field label="Status" error={e.status?.message}>
            {(_id, d, labelId) => (
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select
                    aria-labelledby={labelId}
                    aria-describedby={d}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    options={STATUSES.map((s) => ({
                      value: s,
                      label: STATUS_LABELS[s],
                      icon: <span className={`status-dot status-dot-${s}`} aria-hidden />,
                    }))}
                  />
                )}
              />
            )}
          </Field>
          <Field label="Priority">
            {(_id, _d, labelId) => (
              <Controller
                control={control}
                name="priority"
                render={({ field }) => (
                  <Select
                    aria-labelledby={labelId}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    options={PRIORITIES.map((p) => ({
                      value: p,
                      label: PRIORITY_LABELS[p],
                      icon: (
              <span className={`priority priority-${p}`} style={{ width: 18 }} aria-hidden>
                {PRIORITY_MARKS[p]}
              </span>
            ),
                    }))}
                  />
                )}
              />
            )}
          </Field>
          <Field label="Assignee" error={e.assignee_id?.message}>
            {(_id, d, labelId) => (
              <Controller
                control={control}
                name="assignee_id"
                render={({ field }) => (
                  <Select
                    aria-labelledby={labelId}
                    aria-describedby={d}
                    invalid={!!e.assignee_id}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    options={[
                      { value: "", label: "Unassigned" },
                      ...members.map((m) => ({
                        value: String(m.user.id),
                        label: m.user.full_name,
                        icon: <Avatar name={m.user.full_name} size="sm" />,
                      })),
                    ]}
                  />
                )}
              />
            )}
          </Field>
          <Field label="Due date" error={e.due_date?.message}>
            {(_id, d, labelId) => (
              <Controller
                control={control}
                name="due_date"
                render={({ field }) => (
                  <DatePicker
                    aria-labelledby={labelId}
                    aria-describedby={d}
                    invalid={!!e.due_date}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            )}
          </Field>
        </div>
        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={formState.isSubmitting}>
            {task ? "Save changes" : "Create task"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
