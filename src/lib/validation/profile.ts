import { z } from "zod";

function isValidIanaTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const onboardingSchema = z.object({
  display_name: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(40, "Display name must be 40 characters or fewer."),
  timezone: z
    .string()
    .trim()
    .min(1, "Please select a timezone.")
    .max(64)
    .refine(isValidIanaTimezone, "Please choose a valid IANA timezone."),
  leaderboard_opt_in: z.boolean().default(false),
});

export const updateSettingsSchema = onboardingSchema.extend({
  target_pct: z
    .number()
    .int("Target must be a whole number.")
    .min(1, "Target must be between 1% and 100%.")
    .max(100, "Target must be between 1% and 100%."),
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
