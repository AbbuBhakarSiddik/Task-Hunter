"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  Clock,
  Sparkles,
  X,
} from "lucide-react";
import type {
  AppNotification,
  NotificationCategory,
} from "@/lib/domain/notifications";

const STORAGE_KEY = "task-hunter:notifications:v1";

interface NotificationPrefs {
  readIds: string[];
  dismissedIds: string[];
  sentBrowserIds: string[];
  browserEnabled: boolean;
}

const DEFAULT_PREFS: NotificationPrefs = {
  readIds: [],
  dismissedIds: [],
  sentBrowserIds: [],
  browserEnabled: false,
};

function loadPrefs(): NotificationPrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      readIds: Array.isArray(parsed.readIds) ? parsed.readIds.slice(-80) : [],
      dismissedIds: Array.isArray(parsed.dismissedIds) ? parsed.dismissedIds.slice(-80) : [],
      sentBrowserIds: Array.isArray(parsed.sentBrowserIds) ? parsed.sentBrowserIds.slice(-80) : [],
      browserEnabled: Boolean(parsed.browserEnabled),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePrefs(prefs: NotificationPrefs) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function CategoryIcon({ category }: { category: NotificationCategory }) {
  if (category === "warning") {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-700">
        <AlertTriangle className="h-4 w-4" />
      </span>
    );
  }
  if (category === "motivation") {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-700">
        <Sparkles className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)]/15 text-[var(--accent)]">
      <Clock className="h-4 w-4" />
    </span>
  );
}

export function NotificationBell({
  notifications,
  align = "right",
}: {
  notifications: AppNotification[];
  align?: "left" | "right";
}) {
  const [open, setOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const [prefs, setPrefs] = React.useState<NotificationPrefs>(DEFAULT_PREFS);
  const [permission, setPermission] = React.useState<NotificationPermission | "unsupported">(
    "unsupported"
  );
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setMounted(true);
    setPrefs(loadPrefs());
    if (typeof window !== "undefined" && "Notification" in window) {
      setPermission(Notification.permission);
    }
  }, []);

  // Close popover on outside click / Escape
  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const visible = React.useMemo(
    () => notifications.filter((n) => !prefs.dismissedIds.includes(n.id)),
    [notifications, prefs.dismissedIds]
  );

  const unreadCount = React.useMemo(
    () => visible.filter((n) => !prefs.readIds.includes(n.id)).length,
    [visible, prefs.readIds]
  );

  // Fire browser Notification API alerts once per ID while app is open
  React.useEffect(() => {
    if (!mounted || !prefs.browserEnabled || permission !== "granted") return;
    const nextUnsent = visible.find(
      (n) => !prefs.readIds.includes(n.id) && !prefs.sentBrowserIds.includes(n.id)
    );
    if (!nextUnsent) return;

    try {
      new Notification(`Task Hunter — ${nextUnsent.title}`, {
        body: nextUnsent.body,
        tag: nextUnsent.id,
      });
    } catch {
      // Some mobile browsers disallow direct constructor without SW
    }

    const updated: NotificationPrefs = {
      ...prefs,
      sentBrowserIds: [...prefs.sentBrowserIds, nextUnsent.id].slice(-80),
    };
    setPrefs(updated);
    savePrefs(updated);
  }, [mounted, permission, prefs, visible]);

  const markAllRead = () => {
    const updated: NotificationPrefs = {
      ...prefs,
      readIds: Array.from(new Set([...prefs.readIds, ...visible.map((n) => n.id)])).slice(-80),
    };
    setPrefs(updated);
    savePrefs(updated);
  };

  const dismissOne = (id: string) => {
    const updated: NotificationPrefs = {
      ...prefs,
      dismissedIds: Array.from(new Set([...prefs.dismissedIds, id])).slice(-80),
    };
    setPrefs(updated);
    savePrefs(updated);
  };

  const toggleBrowserAlerts = async () => {
    if (permission === "unsupported") return;

    if (prefs.browserEnabled) {
      const updated = { ...prefs, browserEnabled: false };
      setPrefs(updated);
      savePrefs(updated);
      return;
    }

    let currentPerm = permission;
    if (currentPerm === "default") {
      try {
        currentPerm = await Notification.requestPermission();
        setPermission(currentPerm);
      } catch {
        return;
      }
    }

    if (currentPerm === "granted") {
      const updated = { ...prefs, browserEnabled: true };
      setPrefs(updated);
      savePrefs(updated);
      try {
        new Notification("Task Hunter alerts enabled", {
          body: "You'll get task reminders and warnings while the app is open.",
          tag: "task-hunter-welcome",
        });
      } catch {
        // Ignore browser restriction
      }
    }
  };

  const alignClass =
    align === "left"
      ? "left-0 bottom-12 origin-bottom-left"
      : "right-0 top-11 origin-top-right";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications${mounted && unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        aria-expanded={open}
        className="control-surface relative inline-flex h-9 w-9 items-center justify-center rounded-lg border text-[var(--fg-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
      >
        {mounted && unreadCount > 0 ? (
          <BellRing className="h-4 w-4 text-[var(--accent)]" />
        ) : (
          <Bell className="h-4 w-4" />
        )}
        {mounted && unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[10px] font-bold text-white shadow-sm">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className={`card-surface absolute z-50 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border shadow-2xl ${alignClass}`}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold">Notifications</h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[var(--accent)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                  {unreadCount} new
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  title="Mark all read"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--fg-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--fg-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* List */}
          <div className="max-h-80 overflow-y-auto p-2">
            {visible.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-[var(--fg-muted)]">
                You&apos;re all caught up! No active alerts right now.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {visible.map((item) => {
                  const isUnread = !prefs.readIds.includes(item.id);
                  return (
                    <li
                      key={item.id}
                      className={`group flex items-start gap-2.5 rounded-xl p-2.5 transition ${
                        isUnread ? "bg-[var(--surface-muted)]" : "hover:bg-[var(--surface-muted)]/60"
                      }`}
                    >
                      <CategoryIcon category={item.category} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1">
                          <p className="text-xs font-semibold leading-snug text-[var(--fg)]">
                            {item.title}
                          </p>
                          <button
                            type="button"
                            onClick={() => dismissOne(item.id)}
                            aria-label={`Dismiss ${item.title}`}
                            className="shrink-0 rounded p-0.5 text-[var(--fg-muted)] hover:bg-[var(--border)]/60 hover:text-[var(--fg)]"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--fg-muted)]">
                          {item.body}
                        </p>
                        <Link
                          href={item.href}
                          onClick={() => setOpen(false)}
                          className="mt-1 inline-block text-[11px] font-medium text-[var(--accent)] hover:underline"
                        >
                          {item.ctaLabel} →
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Browser alert toggle footer */}
          <div className="border-t border-[var(--border)] px-4 py-2.5">
            {permission === "unsupported" ? (
              <p className="text-[11px] text-[var(--fg-muted)]">
                Browser alerts are not supported on this device.
              </p>
            ) : permission === "denied" ? (
              <p className="text-[11px] text-[var(--fg-muted)]">
                Browser alerts blocked. Allow notifications in your browser site settings.
              </p>
            ) : (
              <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--fg)]">
                  Browser alerts while open
                </span>
                <input
                  type="checkbox"
                  checked={prefs.browserEnabled && permission === "granted"}
                  onChange={toggleBrowserAlerts}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
              </label>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
