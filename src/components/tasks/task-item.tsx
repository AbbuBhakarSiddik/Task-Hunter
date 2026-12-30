"use client";

import * as React from "react";
import { Check, Loader2, Pencil, Trash2, X } from "lucide-react";
import type { Task } from "@/lib/types/database";
import { TASK_MAX_LENGTH } from "@/lib/validation/tasks";

interface TaskItemProps {
  task: Task;
  readOnly: boolean;
  onToggle: (task: Task) => Promise<void>;
  onUpdateTitle: (id: string, title: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<void>;
}

export function TaskItem({
  task,
  readOnly,
  onToggle,
  onUpdateTitle,
  onDelete,
}: TaskItemProps) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(task.title);
  const [saving, setSaving] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [toggling, setToggling] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setDraft(task.title);
  }, [task.title]);

  React.useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const handleToggle = async () => {
    if (readOnly || toggling) return;
    setToggling(true);
    try {
      await onToggle(task);
    } finally {
      setToggling(false);
    }
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (trimmed === task.title) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      const ok = await onUpdateTitle(task.id, trimmed);
      if (ok) setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setDraft(task.title);
    setEditing(false);
  };

  const handleDelete = async () => {
    if (readOnly || deleting) return;
    setDeleting(true);
    try {
      await onDelete(task.id);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <li
      className={`card-surface group flex items-start gap-3 rounded-xl border px-3.5 py-3 transition ${
        task.is_completed ? "opacity-80" : ""
      }`}
    >
      {/* Completion checkbox */}
      <button
        type="button"
        onClick={handleToggle}
        disabled={readOnly || toggling || editing}
        aria-label={
          readOnly
            ? task.is_completed
              ? "Completed (read-only)"
              : "Incomplete (read-only)"
            : task.is_completed
              ? `Mark "${task.title}" incomplete`
              : `Mark "${task.title}" complete`
        }
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
          task.is_completed
            ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
            : "border-[var(--border)] bg-[var(--input-bg)] hover:border-[var(--accent)]"
        } ${readOnly ? "cursor-default opacity-70" : "cursor-pointer"}`}
      >
        {toggling ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : task.is_completed ? (
          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
        ) : null}
      </button>

      {/* Title or inline editor */}
      <div className="min-w-0 flex-1">
        {editing ? (
          <form onSubmit={handleSave} className="space-y-1.5">
            <input
              ref={inputRef}
              type="text"
              value={draft}
              maxLength={TASK_MAX_LENGTH}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") handleCancel();
              }}
              aria-label="Edit task title"
              className="w-full rounded-lg border border-[var(--accent)] bg-[var(--input-bg)] px-2.5 py-1.5 text-sm text-[var(--fg)] outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[11px] ${
                  draft.length >= TASK_MAX_LENGTH - 15
                    ? "text-amber-700"
                    : "text-[var(--fg-muted)]"
                }`}
              >
                {draft.length} / {TASK_MAX_LENGTH}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={saving}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-xs text-[var(--fg-muted)] hover:bg-[var(--surface-muted)]"
                >
                  <X className="h-3 w-3" />
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !draft.trim()}
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-3 w-3 animate-spin" />}
                  Save
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className={`break-words text-sm leading-snug ${
                task.is_completed ? "text-[var(--fg-muted)] line-through" : "text-[var(--fg)]"
              }`}
            >
              {task.title}
            </span>
            {task.copied_from_task_id && (
              <span className="inline-flex items-center rounded-md bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--fg-muted)]">
                Copied
              </span>
            )}
          </div>
        )}
      </div>

      {/* Edit / Delete actions (Today only) */}
      {!readOnly && !editing && (
        <div className="flex shrink-0 items-center gap-1 opacity-100 md:opacity-0 md:transition md:group-hover:opacity-100 md:focus-within:opacity-100">
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label={`Edit "${task.title}"`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--fg-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            aria-label={`Delete "${task.title}"`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--fg-muted)] transition hover:bg-[var(--danger-bg)] hover:text-[var(--danger)] disabled:opacity-50"
          >
            {deleting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      )}
    </li>
  );
}
