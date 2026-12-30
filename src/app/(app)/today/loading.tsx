export default function TodayLoading() {
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-7 w-32 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
          <div className="h-3.5 w-40 animate-pulse rounded bg-[var(--surface-muted)]" />
        </div>
        <div className="h-9 w-60 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
      </div>
      <div className="h-28 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
      <div className="h-12 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
      <div className="space-y-2">
        <div className="h-14 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]" />
        <div className="h-14 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]" />
        <div className="h-14 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]" />
      </div>
    </div>
  );
}
