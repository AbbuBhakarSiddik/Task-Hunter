"use client";

import * as React from "react";
import { formatDisplayDate } from "@/lib/domain/dates";
import type { HeatmapDay } from "@/lib/domain/scoring";

const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];

function getCellClass(day: HeatmapDay): string {
  if (day.isFuture) return "bg-transparent border border-dashed border-[var(--border)]/60";
  if (day.planned === 0) return "bg-[var(--surface-muted)]";
  if (day.isSuccessful) return "bg-emerald-500";
  if (day.ratio >= 60) return "bg-teal-500/70";
  if (day.ratio >= 30) return "bg-teal-500/40";
  return "bg-teal-500/20";
}

export function ActivityHeatmap({ weeks }: { weeks: HeatmapDay[][] }) {
  const todayCell = React.useMemo(() => {
    for (const week of weeks) {
      for (const day of week) {
        if (day.isToday) return day;
      }
    }
    return null;
  }, [weeks]);

  const [selected, setSelected] = React.useState<HeatmapDay | null>(todayCell);

  return (
    <section className="card-surface rounded-2xl border p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Activity heatmap</h2>
          <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
            Last {weeks.length} weeks (Monday–Sunday)
          </p>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-1.5 text-[11px] text-[var(--fg-muted)]">
          <span>Less</span>
          <span className="h-3 w-3 rounded-[3px] bg-[var(--surface-muted)]" />
          <span className="h-3 w-3 rounded-[3px] bg-teal-500/30" />
          <span className="h-3 w-3 rounded-[3px] bg-teal-500/70" />
          <span className="h-3 w-3 rounded-[3px] bg-emerald-500" title="Successful day" />
          <span>Success</span>
        </div>
      </div>

      {/* Scrollable grid on narrow screens */}
      <div className="mt-4 overflow-x-auto pb-1">
        <div className="inline-flex gap-1.5">
          {/* Day-of-week column */}
          <div className="grid grid-rows-7 gap-1.5 pr-1">
            {DAY_LABELS.map((label, i) => (
              <span
                key={i}
                className="flex h-4 w-3 items-center justify-center text-[10px] text-[var(--fg-muted)]"
              >
                {i % 2 === 0 ? label : ""}
              </span>
            ))}
          </div>

          {/* Weeks */}
          {weeks.map((week, wIdx) => (
            <div key={week[0]?.date ?? wIdx} className="grid grid-rows-7 gap-1.5">
              {week.map((day) => {
                const isActive = selected?.date === day.date;
                return (
                  <button
                    key={day.date}
                    type="button"
                    disabled={day.isFuture}
                    onClick={() => setSelected(day)}
                    onMouseEnter={() => !day.isFuture && setSelected(day)}
                    onFocus={() => !day.isFuture && setSelected(day)}
                    aria-label={
                      day.isFuture
                        ? `${day.date} (upcoming)`
                        : `${day.date}: ${day.completed}/${day.planned} tasks${day.isSuccessful ? " (successful)" : ""}`
                    }
                    className={`h-4 w-4 rounded-[3px] transition ${getCellClass(day)} ${
                      day.isToday ? "ring-1 ring-[var(--fg)] ring-offset-1 ring-offset-[var(--surface)]" : ""
                    } ${isActive && !day.isFuture ? "scale-110 ring-2 ring-[var(--accent)]" : ""}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Active day readout (never clipped on mobile) */}
      <div className="mt-3 rounded-xl bg-[var(--surface-muted)] px-3.5 py-2.5 text-xs">
        {selected ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">
              {formatDisplayDate(selected.date)}
              {selected.isToday ? " (Today)" : ""}
            </span>
            <span className="text-[var(--fg-muted)] tabular-nums">
              {selected.planned === 0
                ? "No tasks planned"
                : `${selected.completed}/${selected.planned} completed (${selected.ratio.toFixed(0)}% vs ${selected.targetPct}% target)${
                    selected.isSuccessful ? " · Successful day" : ""
                  }`}
            </span>
          </div>
        ) : (
          <span className="text-[var(--fg-muted)]">Tap or hover a square to inspect a day.</span>
        )}
      </div>
    </section>
  );
}
