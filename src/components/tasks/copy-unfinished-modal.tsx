"use client";

import * as React from "react";
import { Copy, Loader2, X } from "lucide-react";
import { formatShortDate } from "@/lib/domain/dates";

export interface UnfinishedCandidate {
  id: string;
  title: string;
  task_date: string;
}

interface CopyUnfinishedModalProps {
  open: boolean;
  onClose: () => void;
  candidates: UnfinishedCandidate[];
  remainingSlots: number;
  onCopy: (ids: string[]) => Promise<boolean>;
}

export function CopyUnfinishedModal({
  open,
  onClose,
  candidates,
  remainingSlots,
  onCopy,
}: CopyUnfinishedModalProps) {
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setSelected(new Set());
    }
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const grouped = React.useMemo(() => {
    const map = new Map<string, UnfinishedCandidate[]>();
    for (const c of candidates) {
      const list = map.get(c.task_date) ?? [];
      list.push(c);
      map.set(c.task_date, list);
    }
    return Array.from(map.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [candidates]);

  if (!open) return null;

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else if (next.size < remainingSlots) {
        next.add(id);
      }
      return next;
    });
  };

  const selectAllAvailable = () => {
    const ids = candidates.slice(0, Math.max(0, remainingSlots)).map((c) => c.id);
    setSelected(new Set(ids));
  };

  const handleSubmit = async () => {
    if (selected.size === 0 || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onCopy(Array.from(selected));
      if (ok) {
        setSelected(new Set());
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="copy-modal-title"
    >
      <div className="card-surface flex max-h-[85vh] w-full max-w-lg flex-col rounded-t-2xl border shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 id="copy-modal-title" className="text-base font-semibold">
              Copy unfinished tasks to today
            </h2>
            <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
              {remainingSlots > 0
                ? `${remainingSlots} slot${remainingSlots === 1 ? "" : "s"} remaining today (max 20/day). Past tasks stay unchanged.`
                : "Today is full (20/20 tasks). Delete a task to make room."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--fg-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {candidates.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--fg-muted)]">
              No unfinished tasks from the last 30 days to copy.
            </p>
          ) : (
            <div className="space-y-4">
              {remainingSlots > 0 && (
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={selectAllAvailable}
                    className="font-medium text-[var(--accent)] hover:underline"
                  >
                    Select up to {Math.min(candidates.length, remainingSlots)}
                  </button>
                  {selected.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelected(new Set())}
                      className="text-[var(--fg-muted)] hover:underline"
                    >
                      Clear selection
                    </button>
                  )}
                </div>
              )}

              {grouped.map(([date, items]) => (
                <div key={date}>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--fg-muted)]">
                    {formatShortDate(date)}
                  </h3>
                  <ul className="space-y-1.5">
                    {items.map((item) => {
                      const isChecked = selected.has(item.id);
                      const disabled = !isChecked && selected.size >= remainingSlots;
                      return (
                        <li key={item.id}>
                          <label
                            className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-sm transition ${
                              isChecked
                                ? "border-[var(--accent)] bg-[var(--accent)]/5"
                                : "border-[var(--border)] hover:bg-[var(--surface-muted)]"
                            } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={disabled}
                              onChange={() => toggle(item.id)}
                              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                            />
                            <span className="break-words">{item.title}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border)] px-3.5 py-2 text-sm font-medium hover:bg-[var(--surface-muted)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={selected.size === 0 || submitting || remainingSlots <= 0}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            <span>
              Copy {selected.size > 0 ? selected.size : ""} to today
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
