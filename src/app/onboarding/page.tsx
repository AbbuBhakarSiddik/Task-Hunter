import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OnboardingForm } from "@/components/onboarding-form";
import { ThemeToggle } from "@/components/theme-toggle";

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, onboarded")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.onboarded) {
    redirect("/today");
  }

  const defaultName =
    profile?.display_name ||
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    "User";

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <div className="card-surface w-full max-w-md rounded-2xl border p-8">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--fg)]">Set up your profile</h1>
        <p className="mt-1.5 mb-6 text-sm text-[var(--fg-muted)]">
          Confirm your display name, timezone, and leaderboard privacy before adding tasks.
        </p>

        <OnboardingForm defaultName={defaultName} />
      </div>
    </main>
  );
}
