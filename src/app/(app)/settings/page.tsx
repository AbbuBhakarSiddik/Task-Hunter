import { redirect } from "next/navigation";
import { getCurrentProfile, getServerAuth } from "@/lib/supabase/queries";
import { SettingsForm } from "@/components/settings-form";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { user } = await getServerAuth();
  if (!user) redirect("/login");

  const profile = await getCurrentProfile();
  if (!profile) redirect("/onboarding");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="page-subtitle mt-0.5 text-xs">
          Manage your profile, target ratio, leaderboard privacy, and account data.
        </p>
      </div>

      <SettingsForm profile={profile} />
    </div>
  );
}
