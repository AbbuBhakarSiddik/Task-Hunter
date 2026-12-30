"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  Lock,
  Plus,
  X,
} from "lucide-react";
import type { Task } from "@/lib/types/database";
import { formatDisplayDate, shiftDate } from "@/lib/domain/dates";
import {
  copyTasksToToday,
  createTask,
  deleteTask,
  toggleTaskCompletion,
  updateTaskTitle,
} from "@/lib/actions/tasks";
import { TASK_DAILY_LIMIT, TASK_MAX_LENGTH } from "@/lib/validation/tasks";
import { TaskItem } from "@/components/tasks/task-item";
import {
  CopyUnfinishedModal,
  type UnfinishedCandidate,
} from "@/components/tasks/copy-unfinished-modal";

interface TaskWorkspaceProps {
  selectedDate: string;
  today: string;
  timezone: string;
  targetPct: number;
  initialTasks: Task[];
  todayTaskCount: number;
  unfinishedCandidates: UnfinishedCandidate[];
  pastDayCopyableIds: string[];
}

export function TaskWorkspace({
  selectedDate,
  today,
  timezone,
  targetPct,
  initialTasks,
  todayTaskCount,
  unfinishedCandidates,
  pastDayCopyableIds,
}: TaskWorkspaceProps) {
  const router = useRouter();
  const isToday = selectedDate === today;

  const [tasks, setTasks] = React.useState<Task[]>(initialTasks);
  const [candidates, setCandidates] = React.useState<UnfinishedCandidate[]>(unfinishedCandidates);
  const [copyableTodayIds, setCopyableTodayIds] = React.useState<string[]>(pastDayCopyableIds);
  const [currentTodayCount, setCurrentTodayCount] = React.useState<number>(todayTaskCount);

  const [newTitle, setNewTitle] = React.useState("");
  const [adding, setAdding] = React.useState(false);
  const [copyingDay, setCopyingDay] = React.useState(false);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  // Sync state when navigating between dates or after router.refresh()
  React.useEffect(() => {
    setTasks(initialTasks);
  }, [initialTasks, selectedDate]);

  React.useEffect(() => {
    setCandidates(unfinishedCandidates);
  }, [unfinishedCandidates]);

  React.useEffect(() => {
    setCopyableTodayIds(pastDayCopyableIds);
  }, [pastDayCopyableIds]);

  React.useEffect(() => {
    setCurrentTodayCount(todayTaskCount);
  }, [todayTaskCount]);

  // Derived daily metrics (exact integer math matching DB rule)
  const planned = tasks.length;
  const completed = tasks.filter((t) => t.is_completed).length;
  const ratio = planned === 0 ? 0 : Math.round((completed / planned) * 10000) / 100;
  const isSuccessfulDay = planned >= 3 && completed * 100 >= planned * targetPct;
  const remainingSlots = Math.max(0, TASK_DAILY_LIMIT - (isToday ? planned : currentTodayCount));

  const prevDate = shiftDate(selectedDate, -1);
  const nextDate = shiftDate(selectedDate, 1);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed || adding) return;
    setError(null);
    setNotice(null);
    setAdding(true);

    try {
      const res = await createTask(trimmed);
      if (!res.ok || !res.task) {
        setError(res.error ?? "Could not add task.");
        return;
      }
      setTasks((prev) => [...prev, res.task!]);
      setCurrentTodayCount((c) => c + 1);
      setNewTitle("");
    } finally {
      setAdding(false);
    }
  };

  const handleToggle = async (task: Task) => {
    setError(null);
    setNotice(null);
    const nextVal = !task.is_completed;

    // Optimistic update
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, is_completed: nextVal } : t))
    );

    const res = await toggleTaskCompletion(task.id, nextVal);
    if (!res.ok || !res.task) {
      // Roll back
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, is_completed: task.is_completed } : t))
      );
      setError(res.error ?? "Could not update task.");
      return;
    }

    setTasks((prev) => prev.map((t) => (t.id === task.id ? res.task! : t)));
  };

  const handleUpdateTitle = async (id: string, title: string): Promise<boolean> => {
    setError(null);
    setNotice(null);

    const res = await updateTaskTitle(id, title);
    if (!res.ok || !res.task) {
      setError(res.error ?? "Could not edit task.");
      return false;
    }

    setTasks((prev) => prev.map((t) => (t.id === id ? res.task! : t)));
    return true;
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setNotice(null);

    const previous = tasks;
    setTasks((prev) => prev.filter((t) => t.id !== id));
    setCurrentTodayCount((c) => Math.max(0, c - 1));

    const res = await deleteTask(id);
    if (!res.ok) {
      setTasks(previous);
      setCurrentTodayCount(previous.length);
      setError(res.error ?? "Could not delete task.");
      return;
    }

    // If deleted task was copied from a past day, make source eligible again
    router.refresh();
  };

  const handleCopyIds = async (ids: string[]): Promise<boolean> => {
    setError(null);
    setNotice(null);

    const res = await copyTasksToToday(ids);
    if (!res.ok) {
      setError(res.error ?? "Could not copy tasks.");
      return false;
    }

    const copiedSet = new Set(ids);
    setCandidates((prev) => prev.filter((c) => !copiedSet.has(c.id)));
    setCopyableTodayIds((prev) => prev.filter((id) => !copiedSet.has(id)));
    setCurrentTodayCount((c) => c + res.copiedCount);

    if (isToday && res.copiedTasks?.length) {
      setTasks((prev) => [...prev, ...res.copiedTasks!]);
    }

    const skippedNote =
      res.skippedCount > 0 ? ` (${res.skippedCount} skipped due to daily limit/duplicates)` : "";
    setNotice(
      `Copied ${res.copiedCount} task${res.copiedCount === 1 ? "" : "s"} to today${skippedNote}.`
    );
    return true;
  };

  const handleCopyPastDayUnfinished = async () => {
    if (copyableTodayIds.length === 0 || copyingDay) return;
    setCopyingDay(true);
    try {
      const ok = await handleCopyIds(copyableTodayIds);
      if (ok) {
        router.push("/today");
      }
    } finally {
      setCopyingDay(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Date Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="page-title text-2xl font-semibold tracking-tight">
              {isToday ? "Today" : "Past day"}
            </h1>
            {isToday ? (
              <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-xs font-medium text-[var(--accent-fg)] shadow-sm">
                Live
              </span>
            ) : (
              <span className="control-surface inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium text-[var(--fg-muted)]">
                <Lock className="h-3 w-3" />
                Read-only
              </span>
            )}
          </div>
          <p className="page-subtitle mt-0.5 text-xs">Timezone: {timezone}</p>
        </div>

        <div className="flex items-center gap-1.5">
          <Link
            href={`/today?date=${prevDate}`}
            aria-label="Previous day"
            className="control-surface inline-flex h-9 w-9 items-center justify-center rounded-lg border text-[var(--fg-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </Link>

          <div className="control-surface min-w-[164px] rounded-lg border px-3 py-2 text-center text-xs font-medium sm:text-sm">
            {formatDisplayDate(selectedDate)}
          </div>

          {isToday ? (
            <span
              aria-disabled="true"
              className="control-surface inline-flex h-9 w-9 items-center justify-center rounded-lg border text-[var(--fg-muted)] opacity-50"
            >
              <ChevronRight className="h-4 w-4" />
            </span>
          ) : (
            <Link
              href={nextDate === today ? "/today" : `/today?date=${nextDate}`}
              aria-label="Next day"
              className="control-surface inline-flex h-9 w-9 items-center justify-center rounded-lg border text-[var(--fg-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
            >
              <ChevronRight className="h-4 w-4" />
            </Link>
          )}

          {!isToday && (
            <Link
              href="/today"
              className="ml-1 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)]"
            >
              Today
            </Link>
          )}
        </div>
      </div>

      {/* Daily Progress Card */}
      <section className="card-surface rounded-2xl border p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-[var(--fg-muted)]">
              Daily progress ({targetPct}% target)
            </p>
            <p className="mt-0.5 text-xl font-semibold tabular-nums">
              {completed} / {planned}
              <span className="ml-2 text-sm font-normal text-[var(--fg-muted)]">
                ({ratio.toFixed(0)}%)
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            {isSuccessfulDay ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Successful day
              </span>
            ) : (
              <span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-xs text-[var(--fg-muted)]">
                {planned < 3
                  ? `Plan ${3 - planned} more for a qualifying day`
                  : `Need ${targetPct}% to qualify`}
              </span>
            )}
          </div>
        </div>

        {/* Progress bar with target marker */}
        <div className="relative mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isSuccessfulDay ? "bg-emerald-500" : "bg-[var(--accent)]"
            }`}
            style={{ width: `${Math.min(100, ratio)}%` }}
          />
          <div
            aria-hidden="true"
            title={`Target: ${targetPct}%`}
            className="absolute bottom-0 top-0 w-0.5 bg-[var(--fg)]/60"
            style={{ left: `${targetPct}%` }}
          />
        </div>

        <div className="mt-2 flex items-center justify-between text-xs text-[var(--fg-muted)]">
          <span>
            {planned} / {TASK_DAILY_LIMIT} tasks used
          </span>
          {isToday && candidates.length > 0 && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 font-medium text-[var(--accent)] hover:underline"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy unfinished ({candidates.length})
            </button>
          )}
        </div>
      </section>

      {/* Banners */}
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-[var(--danger)]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="shrink-0 opacity-80 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-emerald-600/35 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 shadow-sm"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="shrink-0 opacity-80 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {!isToday && (
        <div className="card-surface flex flex-col gap-3 rounded-xl border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-[var(--fg-muted)]">
            <Lock className="h-4 w-4 shrink-0" />
            <span>Past days are read-only and cannot be edited or completed.</span>
          </div>
          {copyableTodayIds.length > 0 && (
            <button
              type="button"
              onClick={handleCopyPastDayUnfinished}
              disabled={copyingDay || remainingSlots <= 0}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {copyingDay ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy {copyableTodayIds.length} unfinished to today
            </button>
          )}
        </div>
      )}

      {/* Add task form (Today only) */}
      {isToday && (
        <form onSubmit={handleAdd} className="space-y-1.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={newTitle}
              maxLength={TASK_MAX_LENGTH}
              disabled={adding || planned >= TASK_DAILY_LIMIT}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={
                planned >= TASK_DAILY_LIMIT
                  ? "Daily limit reached (20/20 tasks)"
                  : "Add a task for today..."
              }
              aria-label="New task title"
              className="control-surface min-w-0 flex-1 rounded-xl border px-4 py-3 text-sm outline-none transition placeholder:text-[var(--fg-muted)] focus:border-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={adding || !newTitle.trim() || planned >= TASK_DAILY_LIMIT}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {adding ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Add</span>
            </button>
          </div>
          {newTitle.length > 0 && (
            <p
              className={`text-right text-xs ${
                newTitle.length >= TASK_MAX_LENGTH - 15
                  ? "text-amber-600 dark:text-amber-300"
                  : "text-[var(--page-fg-muted)]"
              }`}
            >
              {newTitle.length} / {TASK_MAX_LENGTH}
            </p>
          )}
        </form>
      )}

      {/* Task list / Empty state */}
      {tasks.length === 0 ? (
        <div className="card-surface rounded-2xl border border-dashed px-6 py-12 text-center">
          <p className="text-sm font-medium">
            {isToday ? "No tasks planned for today yet" : "No tasks recorded for this day"}
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            {isToday
              ? "Add at least 3 tasks to qualify for a successful day."
              : "Use the arrows above to browse other days."}
          </p>
          {isToday && candidates.length > 0 && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy unfinished tasks ({candidates.length})
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-2">
          {tasks.map((task) => (
            <TaskItem
              key={task.id}
              task={task}
              readOnly={!isToday}
              onToggle={handleToggle}
              onUpdateTitle={handleUpdateTitle}
              onDelete={handleDelete}
            />
          ))}
        </ul>
      )}

      <CopyUnfinishedModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        candidates={candidates}
        remainingSlots={remainingSlots}
        onCopy={handleCopyIds}
      />
    </div>
  );
}
