import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { ApiError } from "@/api/client";
import type { Project, ProjectStatus } from "@/api/types";
import { Modal, type ModalHandle } from "@/components/Modal";
import { Select } from "@/components/Select";
import { Alert, Button, Field, Input, Textarea, errorMessage } from "@/components/ui";

const schema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120, "Keep it under 120 characters"),
  description: z.string().max(5000).optional(),
  status: z.enum(["active", "archived"]),
});
export type ProjectFormValues = z.infer<typeof schema>;

interface Props {
  project?: Project;
  onClose: () => void;
  onSubmit: (values: { name: string; description: string | null; status: ProjectStatus }) => Promise<unknown>;
}

export function ProjectFormModal({ project, onClose, onSubmit }: Props) {
  const [formError, setFormError] = useState<string | null>(null);
  const modal = useRef<ModalHandle>(null);
  const { register, handleSubmit, formState, setError, control } = useForm<ProjectFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: project?.name ?? "",
      description: project?.description ?? "",
      status: project?.status ?? "active",
    },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await onSubmit({ name: values.name, description: values.description?.trim() || null, status: values.status });
      modal.current?.close();
    } catch (err) {
      const fields = err instanceof ApiError ? err.fieldErrors : {};
      if (Object.keys(fields).length) {
        Object.entries(fields).forEach(([f, m]) => setError(f as "name", { message: m }));
      } else {
        setFormError(errorMessage(err));
      }
    }
  });

  return (
    <Modal title={project ? "Edit project" : "New project"} onClose={onClose} handle={modal}>
      <form className="form-grid" onSubmit={submit} noValidate>
        {formError && <Alert>{formError}</Alert>}
        <div className="form-group">
        <Field label="Name" error={formState.errors.name?.message}>
          {(id, d) => <Input id={id} aria-describedby={d} invalid={!!formState.errors.name} placeholder="Website relaunch" autoFocus {...register("name")} />}
        </Field>
        <Field label="Description" error={formState.errors.description?.message} top>
          {(id, d) => <Textarea id={id} aria-describedby={d} rows={4} placeholder="Optional" {...register("description")} />}
        </Field>
        {project && (
          <Field label="Status">
            {(_id, _d, labelId) => (
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select
                    aria-labelledby={labelId}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    options={[
                      { value: "active", label: "Active" },
                      { value: "archived", label: "Archived" },
                    ]}
                  />
                )}
              />
            )}
          </Field>
        )}
        </div>
        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={() => modal.current?.close()}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={formState.isSubmitting}>
            {project ? "Save changes" : "Create project"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
