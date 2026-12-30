export default function AppLoading() {
  return (
    <div className="space-y-4">
      <div className="h-8 w-40 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
      <div className="h-4 w-64 animate-pulse rounded bg-[var(--surface-muted)]" />
      <div className="grid gap-4 pt-2 sm:grid-cols-2">
        <div className="card-surface h-28 animate-pulse rounded-2xl border" />
        <div className="card-surface h-28 animate-pulse rounded-2xl border" />
      </div>
    </div>
  );
}
