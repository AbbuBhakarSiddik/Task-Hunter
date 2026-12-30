"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { completeOnboarding } from "@/lib/actions/profile";

function getSupportedTimezones(): string[] {
  try {
    if (typeof Intl !== "undefined" && "supportedValuesOf" in Intl) {
      return (Intl as unknown as { supportedValuesOf: (key: string) => string[] }).supportedValuesOf(
        "timeZone"
      );
    }
  } catch {
    // Fallback list below
  }
  return [
    "UTC",
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "Europe/London",
    "Europe/Berlin",
    "Asia/Kolkata",
    "Asia/Singapore",
    "Asia/Tokyo",
    "Australia/Sydney",
  ];
}

export function OnboardingForm({ defaultName }: { defaultName: string }) {
  const timezones = React.useMemo(() => getSupportedTimezones(), []);
  const [displayName, setDisplayName] = React.useState(defaultName);
  const [timezone, setTimezone] = React.useState("UTC");
  const [optIn, setOptIn] = React.useState(false); // Default strictly NO
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected && timezones.includes(detected)) {
        setTimezone(detected);
      }
    } catch {
      // Keep UTC default
    }
  }, [timezones]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const res = await completeOnboarding({
      display_name: displayName,
      timezone,
      leaderboard_opt_in: optIn,
    });

    if (res && !res.ok) {
      setError(res.error ?? "Something went wrong.");
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]"
        >
          {error}
        </div>
      )}

      <div>
        <label htmlFor="display-name" className="mb-1.5 block text-sm font-medium">
          Display name
        </label>
        <input
          id="display-name"
          type="text"
          required
          minLength={2}
          maxLength={40}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="How you appear in the app"
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--input-bg)] px-3.5 py-2.5 text-sm text-[var(--fg)] outline-none transition focus:border-[var(--accent)]"
        />
        <p className="mt-1 text-xs text-[var(--fg-muted)]">2–40 characters. Text only.</p>
      </div>

      <div>
        <label htmlFor="timezone" className="mb-1.5 block text-sm font-medium">
          Timezone
        </label>
        <select
          id="timezone"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--input-bg)] px-3.5 py-2.5 text-sm text-[var(--fg)] outline-none transition focus:border-[var(--accent)]"
        >
          {timezones.map((tz) => (
            <option key={tz} value={tz}>
              {tz}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-[var(--fg-muted)]">
          Used for your daily midnight and Monday–Sunday week boundaries.
        </p>
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
        <input
          type="checkbox"
          checked={optIn}
          onChange={(e) => setOptIn(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
        />
        <span className="text-sm">
          <span className="block font-medium">Show me on the weekly leaderboard</span>
          <span className="block text-xs text-[var(--fg-muted)]">
            Off by default. Only your display name, score, streak, and top badge are visible—never
            your task text.
          </span>
        </span>
      </label>

      <button
        type="submit"
        disabled={submitting}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
        <span>{submitting ? "Saving..." : "Start tracking"}</span>
      </button>
    </form>
  );
}
