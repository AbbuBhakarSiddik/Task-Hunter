import { z } from "zod";

export const TASK_MAX_LENGTH = 140;
export const TASK_DAILY_LIMIT = 20;

export const taskTitleSchema = z
  .string()
  .trim()
  .min(1, "Task title cannot be empty.")
  .max(TASK_MAX_LENGTH, `Task title must be ${TASK_MAX_LENGTH} characters or fewer.`);

export const createTaskSchema = z.object({
  title: taskTitleSchema,
});

export const updateTaskTitleSchema = z.object({
  id: z.string().uuid("Invalid task ID."),
  title: taskTitleSchema,
});

export const toggleTaskSchema = z.object({
  id: z.string().uuid("Invalid task ID."),
  is_completed: z.boolean(),
});

export const deleteTaskSchema = z.object({
  id: z.string().uuid("Invalid task ID."),
});

export const copyTasksSchema = z.object({
  sourceTaskIds: z
    .array(z.string().uuid("Invalid source task ID."))
    .min(1, "Select at least one task to copy.")
    .max(TASK_DAILY_LIMIT, `You can copy at most ${TASK_DAILY_LIMIT} tasks at a time.`),
});
