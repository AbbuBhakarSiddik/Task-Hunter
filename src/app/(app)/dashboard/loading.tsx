export default function DashboardLoading() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="h-7 w-36 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
        <div className="h-3.5 w-56 animate-pulse rounded bg-[var(--surface-muted)]" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="h-24 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]" />
        <div className="h-24 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]" />
        <div className="h-24 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="h-24 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]" />
        <div className="h-24 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]" />
        <div className="h-24 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]" />
      </div>
      <div className="h-64 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]" />
      <div className="h-48 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]" />
    </div>
  );
}
