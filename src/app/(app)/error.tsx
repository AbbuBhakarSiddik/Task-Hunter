"use client";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-6">
      <h2 className="text-base font-semibold text-[var(--danger)]">Something went wrong</h2>
      <p className="mt-1 text-sm text-[var(--danger)]/90">
        {error.message || "Unable to load this page. Please try again."}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 rounded-lg bg-[var(--danger)] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
      >
        Try again
      </button>
    </div>
  );
}
