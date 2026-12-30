"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  onboardingSchema,
  updateSettingsSchema,
  type OnboardingInput,
  type UpdateSettingsInput,
} from "@/lib/validation/profile";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

export async function completeOnboarding(input: OnboardingInput): Promise<ActionResult> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid profile details.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in to continue." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.display_name,
      timezone: parsed.data.timezone,
      leaderboard_opt_in: parsed.data.leaderboard_opt_in,
      onboarded: true,
    })
    .eq("id", user.id);

  if (error) {
    return { ok: false, error: error.message || "Could not save your profile." };
  }

  revalidatePath("/", "layout");
  redirect("/today");
}

export async function updateProfileSettings(
  input: UpdateSettingsInput
): Promise<ActionResult> {
  const parsed = updateSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid settings.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in to update settings." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.display_name,
      timezone: parsed.data.timezone,
      target_pct: parsed.data.target_pct,
      leaderboard_opt_in: parsed.data.leaderboard_opt_in,
    })
    .eq("id", user.id);

  if (error) {
    return { ok: false, error: error.message || "Could not save settings." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
