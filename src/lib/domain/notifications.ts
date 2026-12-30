export type NotificationCategory = "reminder" | "warning" | "motivation";

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string;
  ctaLabel: string;
}

export interface NotificationContext {
  today: string;
  weekStart: string;
  localHour: number; // 0..23 in user's timezone
  targetPct: number;
  todayPlanned: number;
  todayCompleted: number;
  weekSuccessfulDays: number;
  currentWeekStreak: number;
}

/**
 * Returns the current hour (0..23) in the specified IANA timezone.
 */
export function getLocalHourInTimezone(timezone: string, now: Date = new Date()): number {
  const safeTz = timezone || "UTC";
  try {
    const formatted = new Intl.DateTimeFormat("en-US", {
      timeZone: safeTz,
      hour: "numeric",
      hour12: false,
    }).format(now);
    const parsed = Number.parseInt(formatted, 10);
    return Number.isFinite(parsed) ? parsed % 24 : now.getUTCHours();
  } catch {
    return now.getUTCHours();
  }
}

/**
 * Pure, deterministic notification generator based solely on summary stats.
 * Never scans the tasks table and produces stable IDs for per-day deduplication.
 */
export function buildSmartNotifications(ctx: NotificationContext): AppNotification[] {
  const items: AppNotification[] = [];
  const {
    today,
    weekStart,
    localHour,
    targetPct,
    todayPlanned,
    todayCompleted,
    weekSuccessfulDays,
    currentWeekStreak,
  } = ctx;

  const hoursLeft = Math.max(1, 24 - localHour);
  const unfinished = Math.max(0, todayPlanned - todayCompleted);
  const isSuccessfulToday =
    todayPlanned >= 3 && todayCompleted * 100 >= todayPlanned * targetPct;

  // 1. Task planning reminders
  if (todayPlanned === 0) {
    items.push({
      id: `plan-none:${today}`,
      category: localHour >= 16 ? "warning" : "reminder",
      title: "Plan your day",
      body: "No tasks added yet today. Add at least 3 tasks to qualify for a successful day.",
      href: "/today",
      ctaLabel: "Add tasks",
    });
  } else if (todayPlanned < 3) {
    const needed = 3 - todayPlanned;
    items.push({
      id: `plan-min3:${today}:${todayPlanned}`,
      category: "reminder",
      title: `Add ${needed} more task${needed === 1 ? "" : "s"}`,
      body: `You have ${todayPlanned} task${todayPlanned === 1 ? "" : "s"} planned. Plan 3+ to count toward your consistency streak.`,
      href: "/today",
      ctaLabel: "Open Today",
    });
  }

  // 2. Unfinished task reminder / evening deadline warning
  if (todayPlanned > 0 && unfinished > 0) {
    if (localHour >= 18) {
      const requiredCompletions = Math.ceil((todayPlanned * targetPct) / 100);
      const moreForTarget = Math.max(0, requiredCompletions - todayCompleted);

      if (todayPlanned >= 3 && !isSuccessfulToday && moreForTarget > 0) {
        items.push({
          id: `evening-target:${today}:${moreForTarget}`,
          category: "warning",
          title: `About ${hoursLeft}h left today`,
          body: `Complete ${moreForTarget} more task${moreForTarget === 1 ? "" : "s"} to reach your ${targetPct}% target and lock in a successful day.`,
          href: "/today",
          ctaLabel: "Finish tasks",
        });
      } else {
        items.push({
          id: `evening-unfinished:${today}:${unfinished}`,
          category: "warning",
          title: `${unfinished} unfinished task${unfinished === 1 ? "" : "s"} left`,
          body: `Only ~${hoursLeft}h left before midnight in your timezone. Wrap up what you can today.`,
          href: "/today",
          ctaLabel: "Review Today",
        });
      }
    } else {
      items.push({
        id: `unfinished:${today}:${unfinished}`,
        category: "reminder",
        title: `${unfinished} task${unfinished === 1 ? "" : "s"} left today`,
        body: `You've finished ${todayCompleted} of ${todayPlanned}. Keep chipping away!`,
        href: "/today",
        ctaLabel: "View tasks",
      });
    }
  }

  // 3. Motivation: daily & weekly milestones
  if (isSuccessfulToday) {
    items.push({
      id: `day-success:${today}`,
      category: "motivation",
      title: "Successful day locked in",
      body: `Great focus! ${todayCompleted}/${todayPlanned} completed today (${Math.round((todayCompleted / todayPlanned) * 100)}%).`,
      href: "/dashboard",
      ctaLabel: "View progress",
    });
  }

  if (weekSuccessfulDays === 4) {
    items.push({
      id: `week-almost:${weekStart}`,
      category: "motivation",
      title: "1 day from a consistent week",
      body:
        currentWeekStreak > 0
          ? `One more successful day extends your ${currentWeekStreak}-week streak!`
          : "One more successful day this week earns your first consistent week.",
      href: "/badges",
      ctaLabel: "View badges",
    });
  } else if (weekSuccessfulDays >= 5) {
    items.push({
      id: `week-complete:${weekStart}`,
      category: "motivation",
      title: "Consistent week achieved",
      body: `${weekSuccessfulDays} successful days this week! It finalizes globally Monday 12:00 UTC.`,
      href: "/badges",
      ctaLabel: "See milestones",
    });
  }

  // Sort warnings first, then reminders, then motivation
  const priority: Record<NotificationCategory, number> = {
    warning: 0,
    reminder: 1,
    motivation: 2,
  };
  return items.sort((a, b) => priority[a.category] - priority[b.category]);
}
