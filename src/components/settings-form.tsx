"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { updateProfileSettings } from "@/lib/actions/profile";
import type { Profile } from "@/lib/types/database";

function getSupportedTimezones(): string[] {
  try {
    if (typeof Intl !== "undefined" && "supportedValuesOf" in Intl) {
      return (Intl as unknown as { supportedValuesOf: (key: string) => string[] }).supportedValuesOf(
        "timeZone"
      );
    }
  } catch {
    // Fallback list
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

export function SettingsForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const timezones = React.useMemo(() => {
    const list = getSupportedTimezones();
    if (!list.includes(profile.timezone)) {
      return [profile.timezone, ...list];
    }
    return list;
  }, [profile.timezone]);

  const [displayName, setDisplayName] = React.useState(profile.display_name);
  const [timezone, setTimezone] = React.useState(profile.timezone);
  const [targetPct, setTargetPct] = React.useState(profile.target_pct);
  const [optIn, setOptIn] = React.useState(profile.leaderboard_opt_in);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);

  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);

    try {
      const res = await updateProfileSettings({
        display_name: displayName,
        timezone,
        target_pct: targetPct,
        leaderboard_opt_in: optIn,
      });

      if (!res.ok) {
        setError(res.error ?? "Could not save settings.");
        return;
      }

      setSaved(true);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleteError(null);
    setDeleting(true);
    try {
      const res = await fetch("/api/account/delete", { method: "DELETE" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setDeleteError(body?.error ?? "Could not delete account.");
        setDeleting(false);
        return;
      }
      window.location.href = "/login";
    } catch {
      setDeleteError("Network error while deleting account.");
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSave}
        className="card-surface space-y-5 rounded-2xl border p-5 sm:p-6"
      >
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger)]"
          >
            {error}
          </div>
        )}
        {saved && (
          <div
            role="status"
            className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-2 text-sm text-emerald-800"
          >
            Settings saved.
          </div>
        )}

        <div>
          <label htmlFor="settings-name" className="mb-1.5 block text-sm font-medium">
            Display name
          </label>
          <input
            id="settings-name"
            type="text"
            required
            minLength={2}
            maxLength={40}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--input-bg)] px-3.5 py-2.5 text-sm text-[var(--fg)] outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="settings-tz" className="mb-1.5 block text-sm font-medium">
              Timezone
            </label>
            <select
              id="settings-tz"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--input-bg)] px-3.5 py-2.5 text-sm text-[var(--fg)] outline-none focus:border-[var(--accent)]"
            >
              {timezones.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="settings-target" className="mb-1.5 block text-sm font-medium">
              Daily completion target ({targetPct}%)
            </label>
            <input
              id="settings-target"
              type="range"
              min={10}
              max={100}
              step={5}
              value={targetPct}
              onChange={(e) => setTargetPct(Number(e.target.value))}
              className="mt-2 w-full accent-[var(--accent)]"
            />
            <p className="mt-1 text-xs text-[var(--fg-muted)]">
              Applies to today going forward. Past days keep their saved target.
            </p>
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
          <input
            type="checkbox"
            checked={optIn}
            onChange={(e) => setOptIn(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
          />
          <span className="text-sm">
            <span className="block font-medium">Appear on the weekly leaderboard</span>
            <span className="block text-xs text-[var(--fg-muted)]">
              Only your display name, score, streak, and top badge are visible—never task text.
            </span>
          </span>
        </label>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] disabled:opacity-60"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{saving ? "Saving..." : "Save settings"}</span>
        </button>
      </form>

      {/* Danger zone: Account deletion */}
      <section className="rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-5 text-[var(--fg)] shadow-[var(--shadow-card)] sm:p-6">
        <h2 className="text-sm font-semibold text-[var(--danger)]">Delete account</h2>
        <p className="mt-1 text-xs text-[var(--fg-muted)]">
          Permanently deletes your profile, all tasks, stats, and earned badges. This cannot be
          undone.
        </p>

        {deleteError && (
          <p role="alert" className="mt-3 text-xs text-[var(--danger)]">
            {deleteError}
          </p>
        )}

        {confirmDelete ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDeleteAccount}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--danger)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              {deleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Yes, permanently delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              disabled={deleting}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[var(--danger-border)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-bg)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete my account and data
          </button>
        )}
      </section>
    </div>
  );
}
