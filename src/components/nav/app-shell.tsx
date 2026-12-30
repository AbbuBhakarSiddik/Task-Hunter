"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BarChart3,
  CheckSquare,
  LogOut,
  Settings,
  Trophy,
} from "lucide-react";
import { signOut } from "@/lib/actions/profile";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notifications/notification-bell";
import type { AppNotification } from "@/lib/domain/notifications";

const NAV_ITEMS = [
  { href: "/today", label: "Today", icon: CheckSquare },
  { href: "/dashboard", label: "Dashboard", icon: BarChart3 },
  { href: "/badges", label: "Badges", icon: Award },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function AppShell({
  displayName,
  notifications,
  children,
}: {
  displayName: string;
  notifications: AppNotification[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {/* Desktop sidebar */}
      <aside className="nav-surface hidden w-60 shrink-0 flex-col border-r p-4 md:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm">
            <CheckSquare className="h-4 w-4" />
          </div>
          <span className="truncate text-sm font-semibold tracking-tight text-[var(--fg)]">
            Task Hunter
          </span>
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "text-[var(--fg-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-[var(--border)] pt-4">
          <div className="mb-3 flex items-center justify-between gap-2 px-1">
            <span className="truncate text-xs font-medium text-[var(--fg-muted)]">
              {displayName}
            </span>
            <div className="flex items-center gap-1.5">
              <NotificationBell notifications={notifications} align="left" />
              <ThemeToggle />
            </div>
          </div>
          <form action={signOut}>
            <button
              type="submit"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--fg-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="nav-surface sticky top-0 z-20 flex items-center justify-between border-b px-4 py-3 md:hidden">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-fg)]">
            <CheckSquare className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold text-[var(--fg)]">Task Hunter</span>
        </div>
        <div className="flex items-center gap-2">
          <NotificationBell notifications={notifications} align="right" />
          <ThemeToggle />
          <form action={signOut}>
            <button
              type="submit"
              aria-label="Sign out"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--fg-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </form>
        </div>
      </header>

      {/* Main content */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-8">
        {children}
      </main>

      {/* Mobile bottom nav */}
      <nav className="nav-surface fixed bottom-0 left-0 right-0 z-20 grid grid-cols-5 border-t md:hidden">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition ${
                active ? "text-[var(--accent)]" : "text-[var(--fg-muted)]"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
