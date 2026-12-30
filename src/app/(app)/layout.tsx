import { redirect } from "next/navigation";
import { getCurrentProfile, getServerAuth } from "@/lib/supabase/queries";
import { getTodayInTimezone, getWeekStartMonday } from "@/lib/domain/dates";
import {
  buildSmartNotifications,
  getLocalHourInTimezone,
} from "@/lib/domain/notifications";
import { AppShell } from "@/components/nav/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user } = await getServerAuth();

  if (!user) {
    redirect("/login");
  }

  const profile = await getCurrentProfile();

  if (!profile?.onboarded) {
    redirect("/onboarding");
  }

  const today = getTodayInTimezone(profile.timezone);
  const weekStart = getWeekStartMonday(today);
  const localHour = getLocalHourInTimezone(profile.timezone);

  // Two single-row PK/unique lookups — zero task table scans
  const [{ data: todayStat }, { data: weekStat }] = await Promise.all([
    supabase
      .from("daily_stats")
      .select("planned_count, completed_count")
      .eq("user_id", user.id)
      .eq("date", today)
      .maybeSingle(),
    supabase
      .from("weekly_stats")
      .select("successful_days")
      .eq("user_id", user.id)
      .eq("week_start", weekStart)
      .maybeSingle(),
  ]);

  const notifications = buildSmartNotifications({
    today,
    weekStart,
    localHour,
    targetPct: profile.target_pct,
    todayPlanned: todayStat?.planned_count ?? 0,
    todayCompleted: todayStat?.completed_count ?? 0,
    weekSuccessfulDays: weekStat?.successful_days ?? 0,
    currentWeekStreak: profile.current_week_streak,
  });

  return (
    <AppShell displayName={profile.display_name} notifications={notifications}>
      {children}
    </AppShell>
  );
}
