export default function BadgesLoading() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="h-7 w-28 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
        <div className="h-3.5 w-64 animate-pulse rounded bg-[var(--surface-muted)]" />
      </div>
      <div className="card-surface h-36 animate-pulse rounded-2xl border" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-40 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
          />
        ))}
      </div>
    </div>
  );
}
