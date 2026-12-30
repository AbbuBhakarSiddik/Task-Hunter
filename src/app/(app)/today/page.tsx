import { redirect } from "next/navigation";
import { getCurrentProfile, getServerAuth } from "@/lib/supabase/queries";
import {
  getTodayInTimezone,
  isValidDateString,
  shiftDate,
} from "@/lib/domain/dates";
import { TaskWorkspace } from "@/components/tasks/task-workspace";

export const dynamic = "force-dynamic";

export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { supabase, user } = await getServerAuth();

  if (!user) {
    redirect("/login");
  }

  const profile = await getCurrentProfile();

  if (!profile) {
    redirect("/onboarding");
  }

  const today = getTodayInTimezone(profile.timezone);
  const params = await searchParams;
  const rawDate = params.date;

  // Validate date param and block viewing/editing future dates beyond today
  const selectedDate =
    rawDate && isValidDateString(rawDate) && rawDate <= today ? rawDate : today;
  const isToday = selectedDate === today;
  const lookbackStart = shiftDate(today, -30);

  const [
    { data: dayTasks, error: tasksErr },
    { data: dayStat },
    { data: todayRefs },
    { data: pastUnfinished },
  ] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .eq("user_id", user.id)
      .eq("task_date", selectedDate)
      .order("created_at", { ascending: true }),
    supabase
      .from("daily_stats")
      .select("target_pct")
      .eq("user_id", user.id)
      .eq("date", selectedDate)
      .maybeSingle(),
    supabase
      .from("tasks")
      .select("id, copied_from_task_id")
      .eq("user_id", user.id)
      .eq("task_date", today),
    supabase
      .from("tasks")
      .select("id, title, task_date")
      .eq("user_id", user.id)
      .eq("is_completed", false)
      .lt("task_date", today)
      .gte("task_date", lookbackStart)
      .order("task_date", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(100),
  ]);

  if (tasksErr) {
    throw new Error(tasksErr.message);
  }

  const alreadyCopiedIds = new Set(
    (todayRefs ?? [])
      .map((t) => t.copied_from_task_id)
      .filter((id): id is string => Boolean(id))
  );

  const unfinishedCandidates = (pastUnfinished ?? []).filter(
    (t) => !alreadyCopiedIds.has(t.id)
  );

  const pastDayCopyableIds = isToday
    ? []
    : (dayTasks ?? [])
        .filter((t) => !t.is_completed && !alreadyCopiedIds.has(t.id))
        .map((t) => t.id);

  // Use snapshotted target_pct for past days so history remains accurate
  const displayTargetPct =
    !isToday && dayStat?.target_pct ? dayStat.target_pct : profile.target_pct;

  return (
    <TaskWorkspace
      selectedDate={selectedDate}
      today={today}
      timezone={profile.timezone}
      targetPct={displayTargetPct}
      initialTasks={dayTasks ?? []}
      todayTaskCount={todayRefs?.length ?? 0}
      unfinishedCandidates={unfinishedCandidates}
      pastDayCopyableIds={pastDayCopyableIds}
    />
  );
}
