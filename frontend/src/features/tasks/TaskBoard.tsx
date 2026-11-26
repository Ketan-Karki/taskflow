import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { Lock } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { STATUSES, STATUS_LABELS, type Task, type TaskStatus } from "@/api/types";
import { Avatar, DueDate, Priority, StatusDot } from "@/components/ui";

interface Props {
  tasks: Task[];
  onMove: (task: Task, status: TaskStatus) => void;
}

/** Kanban board. Dragging a card between columns changes its status (bonus requirement). */
export function TaskBoard({ tasks, onMove }: Props) {
  const [active, setActive] = useState<Task | null>(null);
  const sensors = useSensors(
    // A small distance threshold keeps plain clicks working as "open task".
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    setActive(null);
    const task = tasks.find((t) => t.id === a.id);
    const status = over?.id as TaskStatus | undefined;
    if (task && status && status !== task.status) onMove(task, status);
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={({ active: a }) => setActive(tasks.find((t) => t.id === a.id) ?? null)}
      onDragCancel={() => setActive(null)}
      onDragEnd={onDragEnd}
    >
      <div className="board">
        {STATUSES.map((status) => (
          <Column key={status} status={status} tasks={tasks.filter((t) => t.status === status)} />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>{active && <TaskCardView task={active} className="overlay" />}</DragOverlay>
    </DndContext>
  );
}

function Column({ status, tasks }: { status: TaskStatus; tasks: Task[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section ref={setNodeRef} className={`column ${isOver ? "column-over" : ""}`} aria-label={STATUS_LABELS[status]}>
      <div className="column-head">
        <StatusDot status={status} />
        {STATUS_LABELS[status]}
        <span className="count">{tasks.length}</span>
      </div>
      {tasks.length === 0 ? (
        <div className="column-empty">{status === "completed" ? "Drag finished tasks here" : "No tasks"}</div>
      ) : (
        tasks.map((task) => <DraggableCard key={task.id} task={task} />)
      )}
    </section>
  );
}

function DraggableCard({ task }: { task: Task }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: task.id,
    disabled: !task.permissions.can_update,
  });
  const navigate = useNavigate();
  return (
    // Read-only cards still open the task, so they must not be announced as disabled.
    <div ref={setNodeRef} {...attributes} {...listeners} aria-disabled={undefined}>
      <TaskCardView
        task={task}
        className={`${isDragging ? "dragging" : ""} ${task.permissions.can_update ? "" : "locked"}`}
        onOpen={() => navigate(`/tasks/${task.id}`)}
      />
    </div>
  );
}

function TaskCardView({ task, className = "", onOpen }: { task: Task; className?: string; onOpen?: () => void }) {
  return (
    <article
      className={`task-card ${className}`}
      onClick={onOpen}
      onKeyDown={(e) => e.key === "Enter" && onOpen?.()}
      title={task.permissions.can_update ? undefined : "Only the creator or assignee can move this task"}
    >
      <div className="task-card-title">{task.title}</div>
      <div className="task-meta">
        <Priority priority={task.priority} />
        {task.due_date && <DueDate date={task.due_date} overdue={task.is_overdue} />}
        <span className="spacer" />
        {!task.permissions.can_update && <Lock size={12} className="lock" aria-label="Read only" />}
        {task.assignee ? (
          <Avatar name={task.assignee.full_name} size="sm" />
        ) : (
          <span className="footnote tertiary">Unassigned</span>
        )}
      </div>
    </article>
  );
}
