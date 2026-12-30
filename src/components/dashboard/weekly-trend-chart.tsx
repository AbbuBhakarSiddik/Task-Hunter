"use client";

import * as React from "react";
import { formatShortDate } from "@/lib/domain/dates";
import type { WeekTrendPoint } from "@/lib/domain/scoring";

interface WeeklyTrendChartProps {
  weeks: WeekTrendPoint[];
  targetPct: number;
}

export function WeeklyTrendChart({ weeks, targetPct }: WeeklyTrendChartProps) {
  const [selectedIndex, setSelectedIndex] = React.useState<number>(weeks.length - 1);
  const active = weeks[selectedIndex] ?? weeks[weeks.length - 1];

  const hasAnyData = weeks.some((w) => w.hasData);

  return (
    <section className="card-surface rounded-2xl border p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">8-week completion trend</h2>
          <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
            Completion ratio per week (dashed line = {targetPct}% target)
          </p>
        </div>

        {active && (
          <div className="text-right text-xs">
            <p className="font-medium">
              Week of {formatShortDate(active.weekStart)}
              {active.isCurrent ? " (current)" : ""}
            </p>
            <p className="text-[var(--fg-muted)] tabular-nums">
              {active.hasData
                ? `${active.completed}/${active.planned} (${active.completionRatio.toFixed(0)}%) · Score ${active.score.toFixed(1)}`
                : "No tasks planned"}
            </p>
          </div>
        )}
      </div>

      {!hasAnyData ? (
        <div className="mt-6 rounded-xl border border-dashed border-[var(--border)] px-4 py-10 text-center text-sm text-[var(--fg-muted)]">
          Complete tasks this week to populate your 8-week trend chart.
        </div>
      ) : (
        <div className="relative mt-5">
          {/* Chart area */}
          <div className="relative h-44 w-full pt-4">
            {/* Horizontal grid lines */}
            {[100, 50, 0].map((val) => (
              <div
                key={val}
                aria-hidden="true"
                className="pointer-events-none absolute left-7 right-0 flex items-center"
                style={{ bottom: `${val}%` }}
              >
                <span className="-ml-7 w-6 text-right text-[10px] text-[var(--fg-muted)] tabular-nums">
                  {val}
                </span>
                <div className="ml-1 h-px flex-1 bg-[var(--border)]" />
              </div>
            ))}

            {/* Target reference line */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-8 right-0 border-t border-dashed border-[var(--fg)]/50"
              style={{ bottom: `${targetPct}%` }}
            />

            {/* Bars */}
            <div className="relative ml-8 grid h-full grid-cols-8 items-end gap-1.5 sm:gap-3">
              {weeks.map((week, idx) => {
                const isSelected = idx === selectedIndex;
                const barHeight = week.hasData ? Math.max(4, week.completionRatio) : 0;

                return (
                  <button
                    key={week.weekStart}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onFocus={() => setSelectedIndex(idx)}
                    aria-label={`Week of ${formatShortDate(week.weekStart)}: ${week.completionRatio.toFixed(0)}% completion, score ${week.score.toFixed(1)}`}
                    className="group relative flex h-full flex-col items-center justify-end focus:outline-none"
                  >
                    {/* Score dot */}
                    {week.hasData && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute z-10 h-2 w-2 rounded-full border border-[var(--surface)] bg-amber-500 transition-transform group-hover:scale-125"
                        style={{ bottom: `calc(${Math.min(100, week.score)}% - 4px)` }}
                      />
                    )}

                    {/* Completion ratio bar */}
                    <div
                      className={`w-full max-w-[36px] rounded-t-md transition-all duration-200 ${
                        !week.hasData
                          ? "h-1 bg-[var(--surface-muted)]"
                          : week.isConsistent
                            ? "bg-emerald-500"
                            : "bg-[var(--accent)]"
                      } ${isSelected ? "ring-2 ring-[var(--fg)]/25 ring-offset-1 ring-offset-[var(--surface)]" : "opacity-85 group-hover:opacity-100"}`}
                      style={week.hasData ? { height: `${barHeight}%` } : undefined}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* X-axis labels */}
          <div className="ml-8 mt-2 grid grid-cols-8 gap-1.5 text-center sm:gap-3">
            {weeks.map((week, idx) => (
              <span
                key={week.weekStart}
                className={`truncate text-[10px] tabular-nums ${
                  idx === selectedIndex
                    ? "font-semibold text-[var(--fg)]"
                    : "text-[var(--fg-muted)]"
                }`}
              >
                {formatShortDate(week.weekStart).replace(" ", "\u00A0")}
              </span>
            ))}
          </div>

          {/* Legend */}
          <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px] text-[var(--fg-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              Consistent week (5+ days)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--accent)]" />
              Active week
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Weekly score (0–100)
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
