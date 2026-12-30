import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types/database";

/**
 * Request-scoped cached auth check so layout.tsx and page.tsx share ONE
 * Supabase Auth call per navigation instead of calling getUser() twice.
 */
export const getServerAuth = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
});

/**
 * Request-scoped cached profile lookup for the signed-in user.
 */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const { supabase, user } = await getServerAuth();
  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return data;
});
