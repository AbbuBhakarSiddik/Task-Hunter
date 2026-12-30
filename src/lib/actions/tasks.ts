"use server";

import { createClient } from "@/lib/supabase/server";
import { getTodayInTimezone } from "@/lib/domain/dates";
import type { Task } from "@/lib/types/database";
import {
  TASK_DAILY_LIMIT,
  copyTasksSchema,
  createTaskSchema,
  deleteTaskSchema,
  toggleTaskSchema,
  updateTaskTitleSchema,
} from "@/lib/validation/tasks";

interface TaskMutationResult {
  ok: boolean;
  error?: string;
  task?: Task;
}

interface CopyTasksResult {
  ok: boolean;
  copiedCount: number;
  skippedCount: number;
  copiedTasks?: Task[];
  error?: string;
}

function formatDbError(message: string | undefined, code?: string): string {
  if (code === "23505") {
    return "This task has already been copied to today.";
  }
  if (!message) return "Something went wrong. Please try again.";
  if (message.includes("Daily limit reached")) {
    return `Daily limit reached: maximum ${TASK_DAILY_LIMIT} tasks per day.`;
  }
  if (message.includes("read-only")) {
    return "Past and future days are read-only.";
  }
  if (message.includes("only be added for today")) {
    return "Tasks can only be added for today.";
  }
  return message;
}

async function getAuthenticatedUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { error: "You must be signed in to manage tasks." as const };
  }

  return { supabase, userId: user.id };
}

export async function createTask(title: string): Promise<TaskMutationResult> {
  const parsed = createTaskSchema.safeParse({ title });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid task." };
  }

  const auth = await getAuthenticatedUser();
  if ("error" in auth) return { ok: false, error: auth.error };

  const { data: profile, error: profileError } = await auth.supabase
    .from("profiles")
    .select("timezone")
    .eq("id", auth.userId)
    .single();

  if (profileError || !profile) {
    return { ok: false, error: "User profile not found." };
  }

  const today = getTodayInTimezone(profile.timezone);

  const { data, error } = await auth.supabase
    .from("tasks")
    .insert({
      user_id: auth.userId,
      task_date: today,
      title: parsed.data.title,
    })
    .select("*")
    .single();

  if (error) {
    return { ok: false, error: formatDbError(error.message, error.code) };
  }

  // Client updates state directly from the returned row; no slow full-page revalidate needed
  return { ok: true, task: data };
}

export async function updateTaskTitle(id: string, title: string): Promise<TaskMutationResult> {
  const parsed = updateTaskTitleSchema.safeParse({ id, title });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid task update." };
  }

  const auth = await getAuthenticatedUser();
  if ("error" in auth) return { ok: false, error: auth.error };

  // RLS + DB trigger enforce ownership and today-only writes without an extra profile query
  const { data, error } = await auth.supabase
    .from("tasks")
    .update({ title: parsed.data.title })
    .eq("id", parsed.data.id)
    .eq("user_id", auth.userId)
    .select("*")
    .maybeSingle();

  if (error) {
    return { ok: false, error: formatDbError(error.message, error.code) };
  }
  if (!data) {
    return { ok: false, error: "Task not found or cannot be edited (past days are read-only)." };
  }

  return { ok: true, task: data };
}

export async function toggleTaskCompletion(
  id: string,
  isCompleted: boolean
): Promise<TaskMutationResult> {
  const parsed = toggleTaskSchema.safeParse({ id, is_completed: isCompleted });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid task update." };
  }

  const auth = await getAuthenticatedUser();
  if ("error" in auth) return { ok: false, error: auth.error };

  // RLS + DB trigger enforce ownership and today-only writes without an extra profile query
  const { data, error } = await auth.supabase
    .from("tasks")
    .update({ is_completed: parsed.data.is_completed })
    .eq("id", parsed.data.id)
    .eq("user_id", auth.userId)
    .select("*")
    .maybeSingle();

  if (error) {
    return { ok: false, error: formatDbError(error.message, error.code) };
  }
  if (!data) {
    return { ok: false, error: "Task not found or cannot be modified (past days are read-only)." };
  }

  return { ok: true, task: data };
}

export async function deleteTask(id: string): Promise<{ ok: boolean; error?: string }> {
  const parsed = deleteTaskSchema.safeParse({ id });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid task ID." };
  }

  const auth = await getAuthenticatedUser();
  if ("error" in auth) return { ok: false, error: auth.error };

  // RLS + DB trigger enforce ownership and today-only deletes without an extra profile query
  const { data, error } = await auth.supabase
    .from("tasks")
    .delete()
    .eq("id", parsed.data.id)
    .eq("user_id", auth.userId)
    .select("id")
    .maybeSingle();

  if (error) {
    return { ok: false, error: formatDbError(error.message, error.code) };
  }
  if (!data) {
    return { ok: false, error: "Task not found or cannot be deleted (past days are read-only)." };
  }

  return { ok: true };
}

export async function copyTasksToToday(sourceTaskIds: string[]): Promise<CopyTasksResult> {
  const uniqueIds = Array.from(new Set(sourceTaskIds));
  const parsed = copyTasksSchema.safeParse({ sourceTaskIds: uniqueIds });
  if (!parsed.success) {
    return {
      ok: false,
      copiedCount: 0,
      skippedCount: 0,
      error: parsed.error.issues[0]?.message ?? "Invalid selection.",
    };
  }

  const auth = await getAuthenticatedUser();
  if ("error" in auth) {
    return { ok: false, copiedCount: 0, skippedCount: 0, error: auth.error };
  }

  const { data: profile, error: profileError } = await auth.supabase
    .from("profiles")
    .select("timezone")
    .eq("id", auth.userId)
    .single();

  if (profileError || !profile) {
    return { ok: false, copiedCount: 0, skippedCount: 0, error: "User profile not found." };
  }

  const today = getTodayInTimezone(profile.timezone);

  const [
    { data: todayTasks, error: todayErr },
    { data: sources, error: srcErr },
  ] = await Promise.all([
    auth.supabase
      .from("tasks")
      .select("id, copied_from_task_id")
      .eq("user_id", auth.userId)
      .eq("task_date", today),
    auth.supabase
      .from("tasks")
      .select("id, title, task_date")
      .eq("user_id", auth.userId)
      .eq("is_completed", false)
      .lt("task_date", today)
      .in("id", parsed.data.sourceTaskIds),
  ]);

  if (todayErr) {
    return {
      ok: false,
      copiedCount: 0,
      skippedCount: 0,
      error: formatDbError(todayErr.message, todayErr.code),
    };
  }
  if (srcErr) {
    return {
      ok: false,
      copiedCount: 0,
      skippedCount: 0,
      error: formatDbError(srcErr.message, srcErr.code),
    };
  }

  const remainingSlots = TASK_DAILY_LIMIT - (todayTasks?.length ?? 0);
  if (remainingSlots <= 0) {
    return {
      ok: false,
      copiedCount: 0,
      skippedCount: parsed.data.sourceTaskIds.length,
      error: `Today already has ${TASK_DAILY_LIMIT} tasks (the daily maximum).`,
    };
  }

  const alreadyCopiedIds = new Set(
    (todayTasks ?? []).map((t) => t.copied_from_task_id).filter((id): id is string => Boolean(id))
  );

  const eligible = (sources ?? []).filter((s) => !alreadyCopiedIds.has(s.id));
  if (eligible.length === 0) {
    return {
      ok: false,
      copiedCount: 0,
      skippedCount: parsed.data.sourceTaskIds.length,
      error: "Selected tasks are already copied to today or already completed.",
    };
  }

  const toInsert = eligible.slice(0, remainingSlots).map((s) => ({
    user_id: auth.userId,
    task_date: today,
    title: s.title,
    copied_from_task_id: s.id,
  }));

  const { data: inserted, error: insertErr } = await auth.supabase
    .from("tasks")
    .insert(toInsert)
    .select("*");

  if (insertErr) {
    return {
      ok: false,
      copiedCount: 0,
      skippedCount: 0,
      error: formatDbError(insertErr.message, insertErr.code),
    };
  }

  return {
    ok: true,
    copiedCount: inserted?.length ?? 0,
    skippedCount: parsed.data.sourceTaskIds.length - (inserted?.length ?? 0),
    copiedTasks: inserted ?? [],
  };
}
